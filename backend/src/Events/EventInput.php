<?php

declare(strict_types=1);

namespace Choir\Events;

use Choir\Auth\AuthProblem;

final class EventInput
{
	public static function validate(array $input): array
	{
		$id = $input['id'] ?? null;
		$revision = $input['revision'] ?? null;
		if (!array_key_exists('id', $input) || ($id === null && $revision !== null)
			|| ($id !== null && (!is_int($id) || $id < 1 || $id > 2147483647
				|| !is_string($revision) || !preg_match('/^[a-f0-9]{64}$/D', $revision)))) {
			throw new AuthProblem(400, 'Invalid event ID or revision. Reopen the event.');
		}

		$title = self::text($input['title'] ?? null, 'Title', 120);
		if ($title === '') {
			throw new AuthProblem(422, 'Enter an event title.');
		}
		$date = $input['date'] ?? null;
		$time = $input['time'] ?? null;
		if (!is_string($date) || !preg_match('/^([1-9]\d{3})-(\d{2})-(\d{2})$/D', $date, $parts)
			|| !checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1])
			|| !is_string($time) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/D', $time)) {
			throw new AuthProblem(422, 'Enter a valid Singapore date and time.');
		}
		return [
			'id' => $id, 'revision' => $revision, 'title' => $title, 'date' => $date, 'time' => $time,
			'note' => self::text($input['note'] ?? null, 'Note', 1024),
			'roles' => self::rows($input['roles'] ?? null, 'role'),
			'hymns' => self::rows($input['hymns'] ?? null, 'hymn'),
		];
	}

	private static function rows(mixed $items, string $kind): array
	{
		if (!is_array($items) || !array_is_list($items)) {
			throw new AuthProblem(400, "Invalid $kind list.");
		}
		$rows = [];
		$seen = [];
		foreach ($items as $index => $item) {
			$label = ucfirst($kind) . ' ' . ($index + 1);
			if (!$item instanceof \stdClass) {
				throw new AuthProblem(400, "Invalid row for $label.");
			}
			if ($kind === 'role') {
				$role = self::text($item->role ?? null, $label, 64);
				$person = self::text($item->person ?? null, "$label person", 64);
				if ($role !== '') {
					$rows[] = [$role, $person];
				} elseif ($person !== '') {
					throw new AuthProblem(422, "$label needs a role for this person.");
				}
				continue;
			}
			$type = self::text($item->type ?? null, "$label type", 32);
			$title = self::text($item->title ?? null, $label, 255);
			if ($type === '' && $title === '') continue;
			if ($type === '') {
				throw new AuthProblem(422, "$label needs a hymn type.");
			}
			$original = $item->originalId ?? null;
			if ($original !== null) {
				if (!is_int($original) || isset($seen[$original])) {
					throw new AuthProblem(422, "Invalid original row for $label.");
				}
				$seen[$original] = true;
			}
			$rows[] = [$type, $title, $original];
		}
		return $rows;
	}

	private static function text(mixed $value, string $field, int $limit): string
	{
		if (!is_string($value) || str_contains($value, "\0")) {
			throw new AuthProblem(422, "Invalid text for $field.");
		}
		if (preg_match_all('/./us', $value) > $limit) {
			throw new AuthProblem(422, "$field allows at most $limit characters.");
		}
		return preg_replace('/^[\s\x{FEFF}]+|[\s\x{FEFF}]+$/u', '', $value);
	}
}
