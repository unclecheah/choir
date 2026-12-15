<?php

declare(strict_types=1);

namespace Choir\Events;

use Choir\Auth\AuthConfig;
use Choir\Auth\AuthProblem;
use Choir\Auth\AuthService;
use Choir\Auth\AuthSession;
use Choir\Auth\AuthStore;
use DateTimeImmutable;
use DateTimeZone;
use Throwable;

final class EventController
{
	public function __construct(private readonly string $webRoot, private readonly string $configDir)
	{
	}

	public function handle(): void
	{
		ini_set('display_errors', '0');
		header('Cache-Control: no-store');
		try {
			$action = $_GET['action'] ?? 'list';
			$method = $action === 'save' ? 'POST' : 'GET';
			if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $method) {
				header('Allow: ' . $method);
				throw new AuthProblem(405, 'Method not allowed.');
			}
			$private = is_file($this->configDir . '/local.php') ? require $this->configDir . '/local.php' : [];
			$session = new AuthSession($private['auth'] ?? []);
			if (!$session->identity()) {
				throw new AuthProblem(401, 'Sign in to view choir events.');
			}
			$database = AuthConfig::connect($private['database'] ?? []);
			$features = AuthConfig::features($this->webRoot);
			$auth = new AuthService(new AuthStore($database), $session, $features['rememberMe'], $_SERVER['REMOTE_ADDR'] ?? 'local');
			$user = $auth->currentUser(restoreRemembered: false);
			if (!$user) {
				throw new AuthProblem(401, 'Sign in to view choir events.');
			}
			if (in_array($action, ['editor', 'catalogue', 'save'], true) && $user['role'] !== 'admin') {
				throw new AuthProblem(403, 'Administrator access is required.');
			}
			$input = $action === 'save' ? $session->postInput(262144) : [];
			session_write_close();

			$defaults = $this->readConfig($this->webRoot . '/config.example.json');
			$config = $this->readConfig($this->webRoot . '/config.json') + $defaults;
			$events = new EventStore($database);
			$colours = is_array($config['litClr'] ?? null) ? $config['litClr'] : ($defaults['litClr'] ?? []);
			$limit = $config['maxEvents'] ?? 10;
			if (!is_int($limit) || $limit < 1) {
				$limit = 10;
			}
			$result = match ($action) {
				'list' => ['events' => $events->upcoming($this->selectedDate(), $colours, $limit, isset($_GET['id']) ? $this->eventId() : null)],
				'save' => ['event' => $events->save(EventInput::validate($input))],
				'detail' => ['event' => $this->eventDetail($events, $config)],
				'editor' => ['event' => $events->editor($this->eventId()) ?? throw new AuthProblem(404, 'This event is no longer available.')],
				'catalogue' => ['books' => (new EventMedia($this->webRoot, $config))->scoreCatalogue()],
				default => throw new AuthProblem(404, 'Event route not found.'),
			};
			echo json_encode($result, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
		} catch (AuthProblem $error) {
			http_response_code($error->status);
			$message = $error->status >= 500 ? 'Choir events are temporarily unavailable.' : $error->getMessage();
			echo json_encode(['error' => $message], JSON_THROW_ON_ERROR);
		} catch (Throwable $error) {
			error_log('Choir events: ' . get_class($error) . ' (' . $error->getCode() . ')');
			http_response_code(503);
			echo '{"error":"Choir events are temporarily unavailable."}';
		}
	}

	private function selectedDate(): string
	{
		$today = new DateTimeImmutable('today', new DateTimeZone(EventStore::TIMEZONE));
		$from = $_GET['from'] ?? $today->format('Y-m-d');
		if (!is_string($from) || !preg_match('/^([1-9]\d{3})-(\d{2})-(\d{2})$/D', $from, $parts)
			|| !checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1])) {
			throw new AuthProblem(400, 'Choose a valid date.');
		}
		return $from;
	}

	private function eventId(): int
	{
		$id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT, [
			'options' => ['min_range' => -2147483648, 'max_range' => 2147483647],
		]);
		if ($id === false) {
			throw new AuthProblem(400, 'Choose a valid event.');
		}
		return $id;
	}

	private function eventDetail(EventStore $events, array $config): array
	{
		$id = $this->eventId();
		$event = $events->detail($id) ?? throw new AuthProblem(404, 'This event is no longer available.');
		$media = new EventMedia($this->webRoot, $config);
		$event['hymns'] = array_map($media->hymn(...), $event['hymns']);
		$event['files'] = $media->eventFiles($id, $event['date']);
		unset($event['date']);
		return $event;
	}

	private function readConfig(string $path): array
	{
		$config = is_file($path) ? json_decode((string) file_get_contents($path), true) : [];
		return is_array($config) ? $config : [];
	}
}
