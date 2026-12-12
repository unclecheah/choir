<?php

declare(strict_types=1);

namespace Choir\Auth;

final class AuthMail
{
	public function __construct(
		private readonly array $config,
		private readonly ?\Closure $deliver = null,
	) {
	}

	public function ready(): bool
	{
		$url = parse_url($this->config['base_url'] ?? '');
		$validUrl = is_array($url) && isset($url['scheme'], $url['host']) && !isset($url['user']) && !isset($url['pass'])
			&& !isset($url['query']) && !isset($url['fragment'])
			&& ($url['scheme'] === 'https' || ($url['scheme'] === 'http'
				&& in_array($url['host'], ['localhost', '127.0.0.1'], true)));
		return $validUrl && $this->validAddress($this->config['mail_from'] ?? '');
	}

	public function sendLink(string $to, string $action, string $token): bool
	{
		if (!$this->ready() || !$this->validAddress($to)) {
			return false;
		}
		[$subject, $message] = match ($action) {
			'verify' => ['Verify your email address', 'Open the link and enter the password you chose to verify your email.'],
			'reset' => ['Reset your password', 'Open the link to choose a new password.'],
			'invite' => ['Your account invitation', 'Open the link to create an account using this email address.'],
		};

		$link = $this->config['base_url'] . '#' . http_build_query(['auth' => $action, 'token' => $token]);
		$body = $message . "\r\n\r\n" . $link . "\r\n\r\nThis link can only be used once.\r\n";
		$headers = [
			'From' => $this->config['mail_from'],
			'Reply-To' => $this->config['mail_from'],
			'Content-Type' => 'text/plain; charset=UTF-8',
		];
		try {
			$send = $this->deliver ?? static fn(...$args) => @mail(...$args);
			if ($send($to, $subject, $body, $headers)) {
				return true;
			}
		} catch (\Throwable) {
			// Keep transport details and recipient addresses out of the response.
		}
		error_log('Choir auth: mail transport did not accept the message.');
		return false;
	}

	private function validAddress(string $address): bool
	{
		return !preg_match('/[\r\n]/', $address) && filter_var($address, FILTER_VALIDATE_EMAIL) !== false;
	}
}
