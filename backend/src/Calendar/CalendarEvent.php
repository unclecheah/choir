<?php

declare(strict_types=1);

namespace Choir\Calendar;

use Choir\Events\EventStore;
use DateInterval;
use DateTimeImmutable;
use DateTimeZone;

final class CalendarEvent
{
	public static function fromEditor(array $event, array $config): array
	{
		$event['note'] ??= '';
		$event['roles'] = array_map(static fn($row) => [$row['role'], $row['person'] ?? ''], $event['roles']);
		$event['hymns'] = array_map(static fn($row) => [$row['type'], $row['title'] ?? ''], $event['hymns']);
		return self::fromDraft($event, $config);
	}

	// Use the same validated, ordered rows as the event transaction.
	public static function fromDraft(array $draft, array $config): array
	{
		$minutes = $config['duration_minutes'] ?? 60;
		if (!is_int($minutes) || $minutes < 1) {
			$minutes = 60;
		}
		$zone = new DateTimeZone($config['timezone'] ?? EventStore::TIMEZONE);
		$start = new DateTimeImmutable($draft['date'] . ' ' . $draft['time'], new DateTimeZone(EventStore::TIMEZONE));
		$end = $start->add(new DateInterval("PT{$minutes}M"));

		return [
			'summary' => $draft['title'],
			'start' => ['dateTime' => $start->setTimezone($zone)->format(DATE_ATOM), 'timeZone' => $zone->getName()],
			'end' => ['dateTime' => $end->setTimezone($zone)->format(DATE_ATOM), 'timeZone' => $zone->getName()],
			'description' => self::description($draft),
		];
	}

	private static function description(array $draft): string
	{
		$sections = [];
		if ($draft['note'] !== '') {
			$sections[] = "=====  Notes  =====\n" . $draft['note'];
		}

		$roles = [];
		foreach ($draft['roles'] as [$role, $person]) {
			$roles[] = "[$role]" . ($person === '' ? '' : " $person");
		}
		if ($roles) {
			$sections[] = "=====  Roles  =====\n" . implode("\n", $roles);
		}

		$hymns = [];
		$previous = null;
		foreach ($draft['hymns'] as [$type, $title]) {
			if ($type !== $previous) {
				$hymns[] = "[$type]";
				$previous = $type;
			}
			if ($title !== '') {
				$hymns[] = '  ' . $title;
			}
		}
		if ($hymns) {
			$sections[] = "=====  Hymns  =====\n" . implode("\n", $hymns);
		}
		return implode("\n\n", $sections);
	}
}
