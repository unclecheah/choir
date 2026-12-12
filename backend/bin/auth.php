<?php

declare(strict_types=1);

use Choir\Auth\AuthConfig;
use Choir\Auth\AuthInput;
use Choir\Auth\AuthMigration;
use Choir\Auth\AuthStore;

if (PHP_SAPI !== 'cli') {
	http_response_code(404);
	exit;
}

require dirname(__DIR__) . '/src/Auth/autoload.php';

$command = $argv[1] ?? '';
if (!in_array($command, ['migrate', 'create-admin', 'prune'], true)) {
	fwrite(STDERR, "Usage: php backend/bin/auth.php migrate|prune\n");
	fwrite(STDERR, "       php backend/bin/auth.php create-admin USERNAME EMAIL DISPLAY_NAME (password on stdin)\n");
	exit(1);
}

try {
	$config = require dirname(__DIR__) . '/config/local.php';
	$database = AuthConfig::connect($config['database'] ?? []);
	if ($command === 'migrate') {
		(new AuthMigration($database))->apply(dirname(__DIR__) . '/database/migrations/auth.sql');
		echo "Authentication schema is ready.\n";
	} elseif ($command === 'create-admin') {
		$account = AuthInput::account([
			'username' => $argv[2] ?? '', 'email' => $argv[3] ?? '', 'displayName' => $argv[4] ?? '',
		]);
		if (!in_array('--email-verified', $argv, true)) {
			fwrite(STDERR, "The admin is created with an unverified email. Use --email-verified only for a mailbox you have verified.\n");
		}
		$password = rtrim((string) fgets(STDIN), "\r\n");
		$hash = AuthInput::passwordHash($password);
		$store = new AuthStore($database);
		$store->transaction(function () use ($account, $hash, $store, $argv): void {
			if ($store->findByIdentifier($account[0]) || $store->findByIdentifier($account[2])) {
				throw new \RuntimeException('This username or email already belongs to an account.');
			}
			$id = $store->createUser($account, $hash, 'admin', in_array('--email-verified', $argv, true));
			$store->query("UPDATE auth_users SET status = 'active' WHERE id = ?", [$id]);
		});
		echo "Admin account created.\n";
	} else {
		$database->exec('DELETE FROM auth_tokens WHERE expires_at <= UTC_TIMESTAMP() OR used_at IS NOT NULL');
		$database->exec('DELETE FROM auth_invites WHERE expires_at <= UTC_TIMESTAMP() OR used_at IS NOT NULL');
		$database->exec('DELETE FROM auth_rate_limits WHERE window_started_at < UTC_TIMESTAMP() - INTERVAL 1 DAY');
		echo "Expired authentication records pruned.\n";
	}
} catch (\Throwable $error) {
	fwrite(STDERR, $error->getMessage() . "\n");
	exit(1);
}
