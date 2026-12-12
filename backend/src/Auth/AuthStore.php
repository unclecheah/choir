<?php

declare(strict_types=1);

namespace Choir\Auth;

use PDO;

final class AuthStore
{
	public function __construct(private readonly PDO $database)
	{
	}

	public function query(string $sql, array $parameters = []): \PDOStatement
	{
		$query = $this->database->prepare($sql);
		$query->execute($parameters);
		return $query;
	}

	public function transaction(callable $work): mixed
	{
		$this->database->beginTransaction();
		try {
			$result = $work();
			$this->database->commit();
			return $result;
		} catch (\Throwable $error) {
			if ($this->database->inTransaction()) {
				$this->database->rollBack();
			}
			throw $error;
		}
	}

	public function findByIdentifier(string $identifier): ?array
	{
		$matches = $this->query(
			'SELECT * FROM auth_users WHERE username = ? OR email = ? LIMIT 2',
			[$identifier, $identifier],
		)->fetchAll();
		return count($matches) === 1 ? $matches[0] : null;
	}

	public function user(string $id, bool $lock = false): ?array
	{
		$sql = 'SELECT * FROM auth_users WHERE id = ?' . ($lock ? ' FOR UPDATE' : '');
		return $this->query($sql, [$id])->fetch() ?: null;
	}

	public function createUser(array $account, string $hash, string $role, bool $verified): string
	{
		$this->query(
			'INSERT INTO auth_users (username, display_name, email, password_hash, role, status, email_verified_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?)',
			[...$account, $hash, $role, $verified ? 'active' : 'pending', $verified ? gmdate('Y-m-d H:i:s') : null],
		);
		return $this->database->lastInsertId();
	}

	public function issueToken(string $user, string $purpose, int $expiry): string
	{
		$token = AuthInput::token();
		$this->query(
			'INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at) VALUES (UNHEX(?), ?, ?, ?)',
			[hash('sha256', $token), $user, $purpose, gmdate('Y-m-d H:i:s', $expiry)],
		);
		return $token;
	}

	public function lockToken(string $token, string $purpose): ?array
	{
		return $this->query(
			'SELECT user_id, expires_at FROM auth_tokens
			 WHERE token_hash = UNHEX(?) AND purpose = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP() FOR UPDATE',
			[hash('sha256', $token), $purpose],
		)->fetch() ?: null;
	}

	public function consumeToken(string $token, string $purpose): void
	{
		$this->query(
			'UPDATE auth_tokens SET used_at = UTC_TIMESTAMP()
			 WHERE token_hash = UNHEX(?) AND purpose = ? AND used_at IS NULL',
			[hash('sha256', $token), $purpose],
		);
	}

	public function discardTokens(string $user, string $purpose): void
	{
		$this->query('DELETE FROM auth_tokens WHERE user_id = ? AND purpose = ?', [$user, $purpose]);
	}
}
