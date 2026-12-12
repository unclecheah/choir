<?php

declare(strict_types=1);

return [
	'database' => [
		'dsn' => 'mysql:host=localhost;dbname=choir;charset=utf8mb4',
		'username' => '',
		'password' => '',
	],
	'auth' => [
		'cookie_prefix' => 'choir_auth',
		'secure_cookies' => true,
		'base_url' => 'https://choir.unclecheah.com/',
		'mail_from' => '',
	],
];
