<?php

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if (($_GET['resource'] ?? '') === 'events') {
	require __DIR__ . '/src/Auth/autoload.php';
	require __DIR__ . '/src/Events/EventStore.php';
	require __DIR__ . '/src/Events/EventInput.php';
	require __DIR__ . '/src/Calendar/CalendarEvent.php';
	require __DIR__ . '/src/Calendar/GoogleHttp.php';
	require __DIR__ . '/src/Calendar/GoogleServiceAccount.php';
	require __DIR__ . '/src/Calendar/GoogleCalendarClient.php';
	require __DIR__ . '/src/Calendar/MissingCalendarEvent.php';
	require __DIR__ . '/src/Calendar/CalendarTarget.php';
	require __DIR__ . '/src/Calendar/CalendarSync.php';
	require __DIR__ . '/src/Events/EventMedia.php';
	require __DIR__ . '/src/Events/EventController.php';
	(new Choir\Events\EventController($webRoot, __DIR__ . '/config'))->handle();
	return;
}

if (($_GET['resource'] ?? '') === 'auth') {
	require __DIR__ . '/src/Auth/autoload.php';
	(new Choir\Auth\AuthController($webRoot, __DIR__ . '/config/local.php'))->handle();
	return;
}

if (($_GET['resource'] ?? '') === 'backgrounds') {
	header('Cache-Control: no-store');
	if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
		http_response_code(405);
		header('Allow: GET, HEAD');
		echo '{"error":"Method not allowed."}';
		return;
	}

	require_once __DIR__ . '/src/Media/BackgroundImages.php';

	$backgrounds = new BackgroundImages($webRoot);
	echo json_encode(['images' => $backgrounds->urls()], JSON_THROW_ON_ERROR);
	return;
}

http_response_code(404);
echo '{"error":"API route not found."}';
