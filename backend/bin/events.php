<?php

declare(strict_types=1);

use Choir\Auth\AuthConfig;
use Choir\Events\EventMigration;

if (PHP_SAPI !== 'cli') {
	http_response_code(404);
	exit;
}

require dirname(__DIR__) . '/src/Auth/autoload.php';
require dirname(__DIR__) . '/src/Events/EventMigration.php';

$command = $argv[1] ?? '';
if ($argc !== (['check' => 2, 'prepare' => 3][$command] ?? 0)) {
	fwrite(STDERR, "Usage: php backend/bin/events.php check\n");
	fwrite(STDERR, "       php backend/bin/events.php prepare DATABASE_NAME\n");
	exit(1);
}

try {
	$config = require dirname(__DIR__) . '/config/local.php';
	$database = AuthConfig::connect($config['database'] ?? []);
	$name = $database->query('SELECT DATABASE()')->fetchColumn();
	echo "Database $name\n";
	$migration = new EventMigration($database);
	$report = $command === 'check' ? $migration->check() : $migration->prepare($argv[2]);
	foreach ($report['counts'] as $table => $count) {
		echo "$table (InnoDB) — $count rows\n";
	}
	foreach ($report['warnings'] as $issue => $count) {
		echo "Warning: $issue — $count\n";
	}
	$label = $command === 'check' ? 'Pending' : 'Applied';
	foreach ($report['changes'] as $sql) {
		echo "$label: $sql\n";
	}
	if (!$report['changes'] || $command === 'prepare') {
		echo "Event schema is ready.\n";
	}
} catch (Throwable $error) {
	fwrite(STDERR, $error->getMessage() . "\n");
	exit(1);
}
