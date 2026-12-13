<?php

declare(strict_types=1);

namespace Choir\Auth;

final class AuthService
{
	private const DUMMY_BCRYPT = '$2y$10$33rLXSqz7IcuWcqrm3zvYudUCdD31MYTqyGqPapB9ofBmAbsjJhn6';
	private const DUMMY_ARGON = '$argon2id$v=19$m=65536,t=4,p=1$WWtYM25pT2N2dE9qMXNoRQ$RMCRHkkRPlInTMReITe+8/r71jHrGnKtJl9v5C22lVc';
	private const INVALID_LOGIN = 'The username, email, or password is incorrect.';
	private readonly AuthRateLimit $limit;

	public function __construct(
		private readonly AuthStore $store,
		private readonly AuthSession $session,
		private readonly bool $rememberEnabled,
		private readonly string $ip,
	) {
		$this->limit = new AuthRateLimit($store);
	}

	public function currentUser(bool $restoreRemembered = true): ?array
	{
		$remember = $this->session->rememberToken();
		if ($remember && !$this->rememberEnabled) {
			$this->forget($remember);
			$remember = null;
		}

		$identity = $this->session->identity();
		if ($identity) {
			$user = $this->store->user($identity['id']);
			if ($user && $user['status'] === 'active' && hash_equals($identity['credential'], hash('sha256', $user['password_hash']))) {
				$this->session->touch();
				return $user;
			}
			$this->session->clear();
		}
		return $remember && $restoreRemembered ? $this->restore($remember) : null;
	}

	public function login(array $input): array
	{
		$this->limit->check('login-ip', $this->ip, 60);
		$identifier = trim(AuthInput::text($input, 'identifier'));
		$password = AuthInput::text($input, 'password');
		$user = $identifier !== '' && strlen($identifier) <= 1016 ? $this->store->findByIdentifier($identifier) : null;
		if ($user) {
			$this->limit->check('login-user', (string) $user['id'], 8);
		}
		$hash = $user['password_hash']
			?? (AuthInput::passwordAlgorithm() === PASSWORD_BCRYPT ? self::DUMMY_BCRYPT : self::DUMMY_ARGON);
		$matches = strlen($password) <= 4096 && !str_contains($password, "\0") && password_verify($password, $hash);
		if (!$user || !$matches || $user['status'] !== 'active') {
			throw new AuthProblem(401, self::INVALID_LOGIN);
		}

		$this->forget($this->session->rememberToken());
		$remember = $this->rememberEnabled && ($input['remember'] ?? false) === true;
		[$user, $token, $expires] = $this->store->transaction(function () use ($user, $remember): array {
			$current = $this->store->user((string) $user['id'], true);
			if (!$current || $current['password_hash'] !== $user['password_hash'] || $current['status'] !== 'active') {
				throw new AuthProblem(401, self::INVALID_LOGIN);
			}
			$this->store->query('UPDATE auth_users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', [$current['id']]);
			$this->limit->clear('login-user', (string) $current['id']);
			$expires = time() + 30 * 86400;
			$token = $remember ? $this->store->issueToken((string) $current['id'], 'remember_me', $expires) : null;
			return [$current, $token, $expires];
		});
		$this->session->signIn($user);
		if ($token) {
			$this->session->setRemember($token, $expires);
		}
		return $user;
	}

	public static function profile(?array $user): ?array
	{
		return $user ? [
			'id' => (string) $user['id'],
			'username' => $user['username'],
			'displayName' => $user['display_name'],
			'role' => $user['role'],
		] : null;
	}

	private function forget(?string $token): void
	{
		try {
			if ($token !== null) {
				$this->store->consumeToken($token, 'remember_me');
			}
		} finally {
			$this->session->setRemember('', 1);
		}
	}

	private function restore(string $token): ?array
	{
		$replacement = $this->store->transaction(function () use ($token): ?array {
			$record = $this->store->lockToken($token, 'remember_me');
			if (!$record) {
				return null;
			}
			$this->store->consumeToken($token, 'remember_me');
			$user = $this->store->user((string) $record['user_id'], true);
			if (!$user || $user['status'] !== 'active') {
				return null;
			}
			$expires = strtotime($record['expires_at'] . ' UTC');
			$newToken = $this->store->issueToken((string) $user['id'], 'remember_me', $expires);
			$this->store->query('UPDATE auth_users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', [$user['id']]);
			return [$user, $newToken, $expires];
		});

		if (!$replacement) {
			$this->session->setRemember('', 1);
			return null;
		}
		[$user, $newToken, $expires] = $replacement;
		$this->session->setRemember($newToken, $expires);
		$this->session->signIn($user);
		return $user;
	}
}
