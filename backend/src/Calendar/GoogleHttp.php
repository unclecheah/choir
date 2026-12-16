<?php

declare(strict_types=1);

namespace Choir\Calendar;

use RuntimeException;

final class GoogleHttp
{
	public const TOKEN_URL = 'https://oauth2.googleapis.com/token';
	private const CALENDARS = 'https://www.googleapis.com/calendar/v3/calendars/';

	public static function exchange(string $assertion): array
	{
		return self::request(self::TOKEN_URL, [
			CURLOPT_POST => true,
			CURLOPT_POSTFIELDS => http_build_query([
				'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
				'assertion' => $assertion,
			]),
		]);
	}

	public static function calendarGet(string $path, string $token): array
	{
		return self::request(self::CALENDARS . $path, [
			CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $token],
		]);
	}

	public static function writeEvent(string $path, string $token, array $entry, ?string $etag = null): array
	{
		$headers = ['Authorization: Bearer ' . $token, 'Content-Type: application/json'];
		if ($etag !== null) {
			$headers[] = 'If-Match: ' . $etag;
		}
		return self::request(self::CALENDARS . $path . '?fields=id,status&sendUpdates=none', [
			CURLOPT_CUSTOMREQUEST => $etag === null ? 'POST' : 'PATCH',
			CURLOPT_HTTPHEADER => $headers,
			CURLOPT_POSTFIELDS => json_encode($entry, JSON_THROW_ON_ERROR),
		]);
	}

	public static function deleteEvent(string $path, string $token, string $etag): void
	{
		// Require one quoted version. A wildcard would bypass the change check.
		if (!preg_match('/^"[\x21\x23-\x7E]+"$/D', $etag)) {
			throw new RuntimeException('Invalid Calendar event version.');
		}
		self::request(self::CALENDARS . $path . '?sendUpdates=none', [
			CURLOPT_CUSTOMREQUEST => 'DELETE',
			CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $token, 'If-Match: ' . $etag],
		]);
	}

	private static function request(string $url, array $options): array
	{
		$curl = curl_init($url);
		curl_setopt_array($curl, $options + [
			CURLOPT_RETURNTRANSFER => true,
			CURLOPT_FOLLOWLOCATION => false,
			CURLOPT_CONNECTTIMEOUT => 5,
			CURLOPT_TIMEOUT => 15,
			CURLOPT_SSL_VERIFYPEER => true,
			CURLOPT_SSL_VERIFYHOST => 2,
		]);
		$response = curl_exec($curl);
		$service = $url === self::TOKEN_URL ? 'Google authentication' : 'Google Calendar';
		if ($response === false) {
			$number = curl_errno($curl);
			$hint = match ($number) {
				CURLE_OPERATION_TIMEDOUT => 'The connection timed out.',
				CURLE_COULDNT_RESOLVE_HOST, CURLE_COULDNT_CONNECT => 'Check the network connection.',
				60, 77 => 'Check the PHP cURL certificate bundle.',
				default => 'Check the HTTPS connection.',
			};
			throw new RuntimeException("$service failed (cURL $number). $hint");
		}

		// Never include a URL, OAuth assertion, access token or raw response in errors.
		$status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
		if (($options[CURLOPT_CUSTOMREQUEST] ?? null) === 'DELETE' && $status >= 200 && $status < 300) {
			if (in_array($status, [200, 204], true) && $response === '') return [];
			throw new RuntimeException('Google did not confirm event removal.');
		}
		$data = json_decode($response, true);
		if (!in_array($status, [200, 201], true)) {
			$hint = match ($status) {
				400 => ($data['error'] ?? null) === 'invalid_grant'
					? 'Check the server clock and service-account key.'
					: 'Check the request and service-account configuration.',
				401 => 'Check the service-account credentials.',
				403 => 'Check API enablement, calendar sharing and quota.',
				404 => 'Check the calendar ID and sharing with the service account.',
				429, 500, 502, 503, 504 => 'Try again later.',
				default => 'Check the Calendar configuration.',
			};
			throw new RuntimeException("$service failed (HTTP $status). $hint", $status);
		}
		if (!is_array($data)) {
			throw new RuntimeException("$service returned an invalid response.");
		}
		return $data;
	}
}
