<?php

declare(strict_types=1);

use Choir\Calendar\CalendarTarget;
use Choir\Calendar\GoogleCalendarClient;
use Choir\Calendar\GoogleServiceAccount;

if (PHP_SAPI !== 'cli') {
	http_response_code(404);
	exit;
}

if ($argc !== 2 || !in_array($argv[1], ['check', 'check-test'], true)) {
	fwrite(STDERR, "Usage: php backend/bin/calendar.php check|check-test\n");
	exit(1);
}

ini_set('display_errors', '0');
require dirname(__DIR__) . '/src/Calendar/GoogleHttp.php';
require dirname(__DIR__) . '/src/Calendar/GoogleServiceAccount.php';
require dirname(__DIR__) . '/src/Calendar/CalendarTarget.php';
require dirname(__DIR__) . '/src/Calendar/GoogleCalendarClient.php';

try {
	$path = dirname(__DIR__) . '/config/local.php';
	if (!is_file($path)) {
		throw new RuntimeException('Create backend/config/local.php using local.example.php.');
	}
	$config = (require $path)['calendar'] ?? [];
	$config['mode'] = $argv[1] === 'check-test' ? 'test' : 'live';
	$target = new CalendarTarget($config);
	$client = new GoogleCalendarClient(
		new GoogleServiceAccount($config['credentials_file'] ?? ''),
		$target,
	);
	$info = $client->check();
	if ($info['name'] !== $target->name) {
		throw new RuntimeException('Unexpected calendar name. Expected ' . $target->name . '.');
	}
	echo "Read-only Google Calendar check succeeded.\n";
	echo "Calendar ", json_encode($info['name'], JSON_UNESCAPED_UNICODE), "\n";
	echo "Time zone ", json_encode($info['timezone'], JSON_UNESCAPED_SLASHES), "\n";
	echo "Calendar access role {$info['role']}\n";
	if (!$info['canEdit']) {
		fwrite(STDERR, "The reported sharing role does not allow editing events.\n");
		exit(2);
	}
	echo "The calendar sharing role permits edits. No write was attempted.\n";
} catch (RuntimeException $error) {
	fwrite(STDERR, $error->getMessage() . "\n");
	exit(1);
} catch (Throwable $error) {
	fwrite(STDERR, "Calendar check failed. Check the private PHP configuration and extensions.\n");
	exit(1);
}
