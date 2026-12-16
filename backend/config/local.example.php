<?php

declare(strict_types=1);

return [
	'database' => [
		'dsn' => 'mysql:host=localhost;dbname=choir;charset=utf8mb4',
		'username' => '',
		'password' => '',
	],
	'calendar' => [
		// off saves to MySQL only. preview shows the Calendar entry after saving.
		// test syncs to Christus Dominus – Test using test_calendar_id.
		// live syncs to Christus Dominus using calendar_id and the production database.
		'mode' => 'preview',
		'duration_minutes' => 60,
		'timezone' => 'Asia/Singapore',
		// calendar.php check reads calendar metadata even when event saves are in preview mode.
		'calendar_id' => '',
		'test_calendar_id' => '',
		'credentials_file' => __DIR__ . '/choir-gcal-write.json',
	],
	'auth' => [
		'cookie_prefix' => 'choir_auth',
		'secure_cookies' => true,
		'base_url' => 'https://choir.unclecheah.com/',
		'mail_from' => '',
	],
];
