<?php

declare(strict_types=1);

namespace Choir\Calendar;

use Choir\Auth\AuthProblem;
use Choir\Events\EventStore;
use Throwable;

final class CalendarSync
{
	public function __construct(private readonly EventStore $events, private readonly array $config)
	{
	}

	public function enabled(): bool
	{
		return in_array($this->config['mode'] ?? '', ['test', 'live'], true);
	}

	private function client(CalendarTarget $target): GoogleCalendarClient
	{
		return new GoogleCalendarClient(
			new GoogleServiceAccount($this->config['credentials_file'] ?? ''),
			$target,
		);
	}

	public function link(int $id): array
	{
		if (!$this->enabled()) return ['link' => null];
		try {
			$storedId = $this->events->editor($id)['gcalid'] ?? null;
			if (!$storedId) return ['link' => null];
			$this->events->checkCalendarMapping($id, $storedId);
			$link = $this->client(new CalendarTarget($this->config))->link($id, $storedId);
			return ['link' => $link, 'gcalid' => $storedId];
		} catch (Throwable $error) {
			error_log('Choir calendar link: ' . get_class($error) . ' (' . $error->getCode() . ')');
			return ['link' => null];
		}
	}

	public function retry(int $id, array $input): array
	{
		if ($input !== [] && (array_keys($input) !== ['recreate'] || !is_string($input['recreate'])
			|| !CalendarTarget::validStoredId($input['recreate']))) {
			throw new AuthProblem(400, 'Invalid calendar request.');
		}
		return ['calendarWarning' => $this->sync($id, $input['recreate'] ?? null)];
	}

	public function sync(int $id, ?string $recreate = null): ?array
	{
		if (!$this->enabled()) {
			throw new AuthProblem(409, 'Calendar sync is disabled.');
		}
		try {
			$target = new CalendarTarget($this->config);
			$client = $this->client($target);
			$this->events->syncCalendar($id, fn(array $current) => $client->sync(
				$current['id'], $current['gcalid'] === '' ? null : $current['gcalid'], CalendarEvent::fromEditor($current, $this->config),
				$recreate,
			));
			return null;
		} catch (MissingCalendarEvent $error) {
			return [
				'message' => "Event saved. The linked entry is missing from {$target->name}.",
				'recreate' => $error->eventId,
			];
		} catch (Throwable $error) {
			error_log('Choir calendar sync: ' . get_class($error) . ' (' . $error->getCode() . ')');
			$name = $target->name ?? 'Google Calendar';
			return ['message' => "Event saved. Could not confirm the update to $name."];
		}
	}
}
