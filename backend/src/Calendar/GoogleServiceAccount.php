<?php

declare(strict_types=1);

namespace Choir\Calendar;

use RuntimeException;

final class GoogleServiceAccount
{
	public function __construct(private readonly string $credentialsFile)
	{
	}

	public function readOnlyToken(): string
	{
		return $this->token('calendar.events.readonly');
	}

	public function eventToken(): string
	{
		return $this->token('calendar.events');
	}

	private function token(string $scope): string
	{
		if (!extension_loaded('openssl') || !extension_loaded('curl')) {
			throw new RuntimeException('Enable the PHP OpenSSL and cURL extensions.');
		}

		$path = $this->credentialsFile;
		if ($path === '' || !stream_is_local($path) || !is_file($path)) {
			throw new RuntimeException('Set calendar.credentials_file to the private service-account JSON file.');
		}
		$contents = @file_get_contents($path);
		if ($contents === false) {
			throw new RuntimeException('PHP cannot read the service-account file.');
		}
		$key = json_decode($contents, true);
		if (($key['type'] ?? null) !== 'service_account'
			|| !is_string($key['client_email'] ?? null) || !filter_var($key['client_email'], FILTER_VALIDATE_EMAIL)
			|| !is_string($key['private_key'] ?? null)) {
			throw new RuntimeException('Expected a Google service-account JSON key.');
		}

		$now = time();
		$header = self::encode('{"alg":"RS256","typ":"JWT"}');
		$claims = self::encode(json_encode([
			'iss' => $key['client_email'],
			'scope' => 'https://www.googleapis.com/auth/' . $scope,
			'aud' => GoogleHttp::TOKEN_URL,
			'iat' => $now,
			'exp' => $now + 3600,
		], JSON_THROW_ON_ERROR));
		$message = "$header.$claims";
		$privateKey = @openssl_pkey_get_private($key['private_key']);
		if (!$privateKey || !openssl_sign($message, $signature, $privateKey, OPENSSL_ALGO_SHA256)) {
			throw new RuntimeException('Could not sign the Google authentication request. Check the private key.');
		}
		$reply = GoogleHttp::exchange($message . '.' . self::encode($signature));
		$token = $reply['access_token'] ?? null;
		if (!is_string($token) || $token === '' || preg_match('/\s/', $token)) {
			throw new RuntimeException('Google authentication returned no usable access token.');
		}
		return $token;
	}

	private static function encode(string $value): string
	{
		return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
	}
}
