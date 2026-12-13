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
$roles = ['create-admin' => 'admin', 'create-member' => 'member'];
if (!isset($roles[$command]) && !in_array($command, ['migrate', 'prune'], true)) {
	fwrite(STDERR, "Usage: php backend/bin/auth.php migrate|prune\n");
	fwrite(STDERR, "       php backend/bin/auth.php create-admin|create-member USERNAME EMAIL DISPLAY_NAME [--email-verified] (password on stdin)\n");
	exit(1);
}

try {
	$config = require dirname(__DIR__) . '/config/local.php';
	$database = AuthConfig::connect($config['database'] ?? []);
	if ($command === 'migrate') {
		(new AuthMigration($database))->apply(dirname(__DIR__) . '/database/migrations/auth.sql');
		echo "Authentication schema is ready.\n";
	} elseif (isset($roles[$command])) {
		$role = $roles[$command];
		$verified = ($argv[5] ?? '') === '--email-verified';
		$account = AuthInput::account([
			'username' => $argv[2] ?? '', 'email' => $argv[3] ?? '', 'displayName' => $argv[4] ?? '',
		]);
		$password = rtrim((string) fgets(STDIN), "\r\n");
		$hash = AuthInput::passwordHash($password, minLength: 1);
		$store = new AuthStore($database);
		$store->transaction(function () use ($account, $hash, $store, $role, $verified): void {
			if ($store->findByIdentifier($account[0]) || $store->findByIdentifier($account[2])) {
				throw new \RuntimeException('This username or email already belongs to an account.');
			}
			$id = $store->createUser($account, $hash, $role, $verified);
			$store->query("UPDATE auth_users SET status = 'active' WHERE id = ?", [$id]);
		});
		echo ucfirst($role) . " account created.\n";
		if (!$verified) {
			fwrite(STDERR, "Email is unverified. Use --email-verified at creation only for a mailbox you have verified.\n");
		}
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
