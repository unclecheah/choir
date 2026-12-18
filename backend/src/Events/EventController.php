<?php

declare(strict_types=1);

namespace Choir\Events;

use Choir\Auth\AuthConfig;
use Choir\Auth\AuthProblem;
use Choir\Auth\AuthService;
use Choir\Auth\AuthSession;
use Choir\Auth\AuthStore;
use Choir\Calendar\CalendarEvent;
use Choir\Calendar\CalendarSync;
use Choir\Calendar\CalendarTarget;
use Choir\Media\ScoreMerger;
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
			$method = in_array($action, ['save', 'delete', 'combine', 'calendar-sync'], true) ? 'POST' : 'GET';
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
			if (($method === 'POST' || in_array($action, ['editor', 'catalogue', 'calendar-link'], true)) && $user['role'] !== 'admin') {
				throw new AuthProblem(403, 'Administrator access is required.');
			}
			$input = $method === 'POST' ? $session->postInput(in_array($action, ['save', 'combine'], true) ? 262144 : 1024) : [];
			session_write_close();

			$events = new EventStore($database);
			if ($action === 'combine') {
				echo json_encode($this->combine($events, $input), JSON_THROW_ON_ERROR);
				return;
			}

			$defaults = $this->readConfig($this->webRoot . '/config.example.json');
			$config = $this->readConfig($this->webRoot . '/config.json') + $defaults;
			$calendar = $private['calendar'] ?? [];
			$sync = new CalendarSync($events, $calendar);
			$colours = is_array($config['litClr'] ?? null) ? $config['litClr'] : ($defaults['litClr'] ?? []);
			$limit = $config['maxEvents'] ?? 10;
			if (!is_int($limit) || $limit < 1) {
				$limit = 10;
			}
			$result = match ($action) {
				'list' => ['events' => $events->upcoming($this->selectedDate(), $colours, $limit, isset($_GET['id']) ? $this->eventId() : null)],
				'save' => ['event' => $this->save($events, $input, $calendar, $sync)],
				'delete' => $this->delete($this->eventId(), $input, $sync),
				'calendar-sync' => $sync->retry($this->eventId(), $input),
				'calendar-link' => $sync->link($this->eventId()),
				'detail' => ['event' => $this->eventDetail($events, $config)],
				'editor' => $this->snapshot($events, $this->eventId()),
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

	private function combine(EventStore $events, array $input): array
	{
		// Only generation needs the private PDF runtime. Keep other event actions independent.
		require_once dirname(__DIR__) . '/Pdf/ScoreDocument.php';
		require_once dirname(__DIR__) . '/Media/ScoreMerger.php';
		require_once __DIR__ . '/EventScores.php';

		$merger = new ScoreMerger($this->webRoot . '/data/music');
		return (new EventScores($events, $merger))->combine($this->eventId(), $input);
	}

	private function snapshot(EventStore $events, int $id): array
	{
		$event = $events->editor($id);
		if ($event !== null) return ['event' => $event];
		// Distinguish verified absence after a lost delete response from a generic 404.
		http_response_code(404);
		return ['error' => 'This event is no longer available.', 'missingId' => $id];
	}

	private function delete(int $id, array $input, CalendarSync $sync): array
	{
		$storedId = $input['gcalid'] ?? null;
		if (count($input) !== 2 || !array_key_exists('gcalid', $input) || !is_string($input['revision'] ?? null)
			|| ($storedId !== null && $storedId !== '' && (!is_string($storedId) || !CalendarTarget::validStoredId($storedId)))) {
			throw new AuthProblem(400, 'Invalid deletion request. Review the event again.');
		}
		$sync->delete($id, $input['revision'], $storedId);
		return ['deletedId' => $id];
	}

	private function save(EventStore $events, array $input, array $calendar, CalendarSync $sync): array
	{
		$draft = EventInput::validate($input);
		$saved = $events->save($draft);
		$mode = $calendar['mode'] ?? 'off';
		if ($mode === 'preview') {
			// The database has committed. A preview problem must never prompt a second save.
			try {
				$saved['calendarPreview'] = CalendarEvent::fromDraft($draft, $calendar);
			} catch (Throwable $error) {
				error_log('Choir calendar preview: ' . get_class($error));
				$saved['calendarPreview'] = null;
			}
		} elseif ($sync->enabled()) {
			$saved['calendarWarning'] = $sync->sync($saved['id']);
		}
		return $saved;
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
