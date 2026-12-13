<?php

declare(strict_types=1);

namespace Choir\Auth;

final class AuthInput
{
	public static function text(array $input, string $key): string
	{
		return is_string($input[$key] ?? null) ? $input[$key] : '';
	}

	public static function account(array $input): array
	{
		$username = trim(self::text($input, 'username'));
		$name = trim(self::text($input, 'displayName'));
		if (!preg_match('/^[A-Za-z0-9_.-]{1,50}$/D', $username)) {
			throw new AuthProblem(422, 'Use up to 50 letters, numbers, dots, underscores, or hyphens for the username.');
		}
		if ($name === '' || !preg_match('/^.{1,100}$/usD', $name)) {
			throw new AuthProblem(422, 'Enter a display name of up to 100 characters.');
		}
		return [$username, $name, self::email(self::text($input, 'email'))];
	}

	public static function email(string $value): string
	{
		$email = strtolower(trim($value));
		if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n]/', $email)) {
			throw new AuthProblem(422, 'Enter a valid email address.');
		}
		return $email;
	}

	public static function passwordHash(string $password, int $minLength = 15): string
	{
		$algorithm = self::passwordAlgorithm();
		$max = $algorithm === PASSWORD_BCRYPT ? 72 : 1024;
		if (strlen($password) > $max || str_contains($password, "\0") || preg_match_all('/./us', $password) < $minLength) {
			$minimum = $minLength === 1 ? '1 character' : "$minLength characters";
			throw new AuthProblem(422, "Use a password of at least $minimum and at most $max bytes.");
		}
		return password_hash($password, $algorithm);
	}

	public static function passwordAlgorithm(): string
	{
		return in_array('argon2id', password_algos(), true) ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT;
	}

	public static function token(): string
	{
		return bin2hex(random_bytes(32));
	}

	public static function validToken(string $token): bool
	{
		return preg_match('/^[a-f0-9]{64}$/D', $token) === 1;
	}
}
