<?php

declare(strict_types=1);

namespace Choir\Auth;

final class AuthRateLimit
{
	public function __construct(private readonly AuthStore $store)
	{
	}

	public function check(string $scope, string $key, int $max, int $window = 900): void
	{
		$digest = hash('sha256', $scope . ':' . $key);
		$allowed = $this->store->transaction(function () use ($digest, $max, $window): bool {
			$now = time();
			$this->store->query(
				'INSERT INTO auth_rate_limits (key_hash, attempts, window_started_at) VALUES (UNHEX(?), 0, UTC_TIMESTAMP())
				 ON DUPLICATE KEY UPDATE attempts = attempts',
				[$digest],
			);
			$bucket = $this->store->query(
				'SELECT attempts, window_started_at, blocked_until FROM auth_rate_limits WHERE key_hash = UNHEX(?) FOR UPDATE',
				[$digest],
			)->fetch();
			$startedAt = strtotime($bucket['window_started_at'] . ' UTC');
			$blockedUntil = $bucket['blocked_until'] === null ? 0 : strtotime($bucket['blocked_until'] . ' UTC');
			if ($blockedUntil > $now) {
				return false;
			}

			$expired = $now - $startedAt >= $window;
			$attempts = $expired ? 1 : $bucket['attempts'] + 1;
			$start = $expired ? $now : $startedAt;
			$this->store->query(
				'UPDATE auth_rate_limits SET attempts = ?, window_started_at = ?, blocked_until = ? WHERE key_hash = UNHEX(?)',
				[$attempts, gmdate('Y-m-d H:i:s', $start),
					$attempts > $max ? gmdate('Y-m-d H:i:s', $start + $window) : null, $digest],
			);
			return $attempts <= $max;
		});

		if (!$allowed) {
			throw new AuthProblem(429, 'Too many attempts. Please try again later.');
		}
	}

	public function clear(string $scope, string $key): void
	{
		$this->store->query('DELETE FROM auth_rate_limits WHERE key_hash = UNHEX(?)', [hash('sha256', $scope . ':' . $key)]);
	}
}
