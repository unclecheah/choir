<?php

declare(strict_types=1);

namespace Choir\Auth;

final class AuthAccounts
{
	private const RESET_MESSAGE = 'If the account can be reset, we’ll email a reset link.';
	private const SIGNUP_MESSAGE = 'If registration can be completed, check your email for a verification link.';
	private const INVALID_LINK = 'This link is invalid, has expired, or has already been used.';
	private readonly AuthRateLimit $limit;

	public function __construct(
		private readonly AuthStore $store,
		private readonly AuthMail $mail,
		private readonly array $features,
		private readonly string $ip,
	) {
		$this->limit = new AuthRateLimit($store);
	}

	public function signUp(array $input): string
	{
		$invitation = trim(AuthInput::text($input, 'invitation'));
		$this->allow($invitation !== '' ? 'invitation' : 'approval');
		$this->limit->check('signup-ip', $this->ip, 12);
		$account = AuthInput::account($input);
		$password = AuthInput::text($input, 'password');
		$passwordHash = AuthInput::passwordHash($password);
		if ($invitation !== '') {
			return $this->acceptInvite($invitation, $account, $passwordHash);
		}

		$this->requireMail();
		try {
			$token = $this->store->transaction(function () use ($account, $password, $passwordHash): ?string {
				$existing = $this->store->findByIdentifier($account[2]);
				if ($existing) {
					$user = $this->store->user((string) $existing['id'], true);
					if (!$user || $user['status'] !== 'pending' || $user['email_verified_at'] !== null
						|| strtolower($user['email']) !== $account[2] || strcasecmp($user['username'], $account[0]) !== 0
						|| !password_verify($password, $user['password_hash'])) {
						return null;
					}
					$id = (string) $user['id'];
				} else {
					if ($this->store->findByIdentifier($account[0])) {
						return null;
					}
					$id = $this->store->createUser($account, $passwordHash, 'member', false);
				}
				$this->store->discardTokens($id, 'verify_email');
				return $this->store->issueToken($id, 'verify_email', time() + 86400);
			});
		} catch (\PDOException $error) {
			if ($error->getCode() !== '23000') {
				throw $error;
			}
			$token = null;
		}
		if ($token) {
			$this->mail->sendLink($account[2], 'verify', $token);
		}
		return self::SIGNUP_MESSAGE;
	}

	public function verify(array $input): string
	{
		$this->allow('approval');
		$this->limit->check('verify-ip', $this->ip, 15);
		$token = $this->readToken($input);
		$password = AuthInput::text($input, 'password');

		$this->store->transaction(function () use ($token, $password): void {
			$record = $this->store->lockToken($token, 'verify_email');
			$user = $record ? $this->store->user((string) $record['user_id'], true) : null;
			if (!$user || $user['status'] !== 'pending' || $user['email_verified_at'] !== null) {
				throw new AuthProblem(400, self::INVALID_LINK);
			}
			if (strlen($password) > 4096 || str_contains($password, "\0") || !password_verify($password, $user['password_hash'])) {
				throw new AuthProblem(422, 'Enter the password you chose when you signed up.');
			}
			$this->store->query('UPDATE auth_users SET email_verified_at = UTC_TIMESTAMP() WHERE id = ?', [$user['id']]);
			$this->store->consumeToken($token, 'verify_email');
		});
		return 'Your email is verified. A choir admin needs to approve your account before you can log in.';
	}

	public function requestReset(array $input): string
	{
		$this->allow('forgotPassword');
		$this->requireMail();
		$this->limit->check('reset-ip', $this->ip, 12);
		$identifier = trim(AuthInput::text($input, 'identifier'));
		$user = $identifier !== '' && strlen($identifier) <= 1016 ? $this->store->findByIdentifier($identifier) : null;
		if (!$user || $user['status'] !== 'active' || $user['email_verified_at'] === null) {
			return self::RESET_MESSAGE;
		}
		try {
			$this->limit->check('reset-user', (string) $user['id'], 3);
		} catch (AuthProblem) {
			return self::RESET_MESSAGE;
		}
		$token = $this->store->issueToken((string) $user['id'], 'reset_password', time() + 3600);
		$this->mail->sendLink($user['email'], 'reset', $token);
		return self::RESET_MESSAGE;
	}

	public function reset(array $input): string
	{
		$this->allow('forgotPassword');
		$this->limit->check('set-password-ip', $this->ip, 15);
		$token = $this->readToken($input);
		$hash = AuthInput::passwordHash(AuthInput::text($input, 'password'));
		$this->store->transaction(function () use ($token, $hash): void {
			$record = $this->store->lockToken($token, 'reset_password');
			$user = $record ? $this->store->user((string) $record['user_id'], true) : null;
			if (!$user || $user['status'] !== 'active' || $user['email_verified_at'] === null) {
				throw new AuthProblem(400, self::INVALID_LINK);
			}
			$this->store->query('UPDATE auth_users SET password_hash = ? WHERE id = ?', [$hash, $user['id']]);
			$this->store->discardTokens((string) $user['id'], 'reset_password');
			$this->store->discardTokens((string) $user['id'], 'remember_me');
		});
		return 'Your password has been reset. You can log in with the new password.';
	}

	public function pending(): array
	{
		$this->allow('approval');
		$rows = $this->store->query(
			"SELECT id, username, display_name, email FROM auth_users
			 WHERE status = 'pending' AND email_verified_at IS NOT NULL ORDER BY id LIMIT 100",
		)->fetchAll();
		return array_map(static fn($row) => [
			'id' => (string) $row['id'],
			'username' => $row['username'],
			'displayName' => $row['display_name'],
			'email' => $row['email'],
		], $rows);
	}

	public function approve(array $input): string
	{
		$this->allow('approval');
		$id = AuthInput::text($input, 'id');
		if (!preg_match('/^[1-9][0-9]{0,19}$/D', $id)) {
			throw new AuthProblem(422, 'Choose a member to approve.');
		}
		$updated = $this->store->query(
			"UPDATE auth_users SET status = 'active' WHERE id = ? AND status = 'pending' AND email_verified_at IS NOT NULL",
			[$id],
		);
		if (!$updated->rowCount()) {
			throw new AuthProblem(409, 'This account is no longer awaiting approval.');
		}
		return 'Account approved.';
	}

	public function invite(array $input, string $admin): string
	{
		$this->allow('invitation');
		$this->requireMail();
		$this->limit->check('invite-admin', $admin, 20);
		$email = AuthInput::email(AuthInput::text($input, 'email'));
		if ($this->store->findByIdentifier($email)) {
			throw new AuthProblem(409, 'This email is already associated with a choir account.');
		}
		$token = AuthInput::token();
		$digest = hash('sha256', $token);
		$this->store->query(
			'INSERT INTO auth_invites (token_hash, email, invited_by, expires_at) VALUES (UNHEX(?), ?, ?, ?)',
			[$digest, $email, $admin, gmdate('Y-m-d H:i:s', time() + 7 * 86400)],
		);
		if (!$this->mail->sendLink($email, 'invite', $token)) {
			$this->store->query('DELETE FROM auth_invites WHERE token_hash = UNHEX(?)', [$digest]);
			throw new AuthProblem(503, 'The invitation email could not be sent. Try again later.');
		}
		return 'Invitation sent.';
	}

	private function acceptInvite(string $token, array $account, string $hash): string
	{
		if (!AuthInput::validToken($token)) {
			throw new AuthProblem(400, self::INVALID_LINK);
		}
		try {
			$this->store->transaction(function () use ($token, $account, $hash): void {
				$digest = hash('sha256', $token);
				$invite = $this->store->query(
					'SELECT email FROM auth_invites WHERE token_hash = UNHEX(?) AND used_at IS NULL
					 AND expires_at > UTC_TIMESTAMP() FOR UPDATE',
					[$digest],
				)->fetch();
				if (!$invite || $invite['email'] !== $account[2]) {
					throw new AuthProblem(400, 'Use a valid invitation and the email address it was sent to.');
				}
				if ($this->store->findByIdentifier($account[0]) || $this->store->findByIdentifier($account[2])) {
					throw new AuthProblem(409, 'This username or email already belongs to an account.');
				}
				$this->store->createUser($account, $hash, 'member', true);
				$this->store->query('UPDATE auth_invites SET used_at = UTC_TIMESTAMP() WHERE token_hash = UNHEX(?)', [$digest]);
			});
		} catch (\PDOException $error) {
			if ($error->getCode() === '23000') {
				throw new AuthProblem(409, 'This username or email already belongs to an account.');
			}
			throw $error;
		}
		return 'Your invitation has been accepted. You can log in now.';
	}

	private function readToken(array $input): string
	{
		$token = AuthInput::text($input, 'token');
		if (!AuthInput::validToken($token)) {
			throw new AuthProblem(400, self::INVALID_LINK);
		}
		return $token;
	}

	private function allow(string $feature): void
	{
		$enabled = $feature === 'forgotPassword'
			? $this->features['forgotPassword']
			: in_array($feature, $this->features['signUpModes'], true);
		if (!$enabled) {
			throw new AuthProblem(404, 'This sign-in option is currently unavailable.');
		}
	}

	private function requireMail(): void
	{
		if (!$this->mail->ready()) {
			throw new AuthProblem(503, 'Email is temporarily unavailable.');
		}
	}
}
