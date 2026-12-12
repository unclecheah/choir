<?php

declare(strict_types=1);

namespace Choir\Auth;

final class AuthSession
{
	private const IDLE_SECONDS = 1800;
	private const MAX_SECONDS = 28800;

	private readonly string $rememberCookie;
	private readonly array $cookieOptions;

	public function __construct(array $config)
	{
		$prefix = $config['cookie_prefix'] ?? 'choir_auth';
		if (!is_string($prefix) || !preg_match('/^[A-Za-z][A-Za-z0-9_]{0,31}$/D', $prefix)) {
			throw new \InvalidArgumentException('Invalid authentication cookie prefix.');
		}
		$this->rememberCookie = $prefix . '_remember';
		$this->cookieOptions = [
			'path' => '/',
			'secure' => ($config['secure_cookies'] ?? true) !== false,
			'httponly' => true,
			'samesite' => 'Lax',
		];

		ini_set('session.use_strict_mode', '1');
		ini_set('session.use_only_cookies', '1');
		ini_set('session.use_trans_sid', '0');
		session_name($prefix . '_session');
		session_set_cookie_params($this->cookieOptions + ['lifetime' => 0]);
		if (!session_start()) {
			throw new \RuntimeException('Could not start authentication session.');
		}
	}

	public function csrf(): string
	{
		return $_SESSION['csrf'] ??= AuthInput::token();
	}

	public function identity(): ?array
	{
		$identity = $_SESSION['identity'] ?? null;
		if ($identity && ($identity['expires'] <= time() || $identity['idle'] <= time())) {
			$this->clear();
			return null;
		}
		return $identity;
	}

	public function signIn(array $user): void
	{
		$this->clear();
		$_SESSION['identity'] = [
			'id' => (string) $user['id'],
			'credential' => hash('sha256', $user['password_hash']),
			'expires' => time() + self::MAX_SECONDS,
			'idle' => time() + self::IDLE_SECONDS,
		];
	}

	public function touch(): void
	{
		$_SESSION['identity']['idle'] = time() + self::IDLE_SECONDS;
	}

	public function clear(): void
	{
		$_SESSION = [];
		if (!session_regenerate_id(true)) {
			throw new \RuntimeException('Could not rotate the authentication session.');
		}
	}

	public function rememberToken(): ?string
	{
		$token = $_COOKIE[$this->rememberCookie] ?? null;
		return is_string($token) && AuthInput::validToken($token) ? $token : null;
	}

	public function setRemember(string $token, int $expires): void
	{
		setcookie($this->rememberCookie, $token, $this->cookieOptions + ['expires' => $expires]);
		if ($token === '') {
			unset($_COOKIE[$this->rememberCookie]);
		} else {
			$_COOKIE[$this->rememberCookie] = $token;
		}
	}
}
