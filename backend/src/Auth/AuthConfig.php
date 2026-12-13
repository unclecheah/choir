<?php

declare(strict_types=1);

namespace Choir\Auth;

final class AuthConfig
{
	public static function features(string $webRoot): array
	{
		$path = $webRoot . '/config.json';
		$config = is_file($path) ? json_decode((string) file_get_contents($path), true) : [];
		$login = $config['login'] ?? [];
		$defaultUser = $config['defaultUser'] ?? 'ctk';
		$modes = $login['signUpModes'] ?? ['approval', 'invitation'];
		$modes = is_array($modes)
			? array_values(array_filter(['approval', 'invitation'], static fn($mode) => in_array($mode, $modes, true)))
			: [];

		return [
			'defaultUser' => is_string($defaultUser) ? trim($defaultUser) : 'ctk',
			'forgotPassword' => ($login['forgotPassword'] ?? false) === true,
			'rememberMe' => ($login['rememberMe'] ?? false) === true,
			'signUpModes' => ($login['signUp'] ?? false) === true ? $modes : [],
		];
	}

	public static function connect(array $config): \PDO
	{
		if (empty($config['dsn'])) {
			throw new AuthProblem(503, 'Sign-in is temporarily unavailable.');
		}

		$database = new \PDO($config['dsn'], $config['username'] ?? '', $config['password'] ?? '', [
			\PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION,
			\PDO::ATTR_DEFAULT_FETCH_MODE => \PDO::FETCH_ASSOC,
			\PDO::ATTR_EMULATE_PREPARES => false,
		]);
		$database->exec("SET time_zone = '+00:00'");
		return $database;
	}
}
