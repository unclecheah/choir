<?php

declare(strict_types=1);

namespace Choir\Calendar;

use RuntimeException;

final class GoogleCalendarClient
{
	public function __construct(
		private readonly GoogleServiceAccount $account,
		private readonly CalendarTarget $target,
	) {
	}

	public function check(): array
	{
		return $this->metadata($this->account->readOnlyToken());
	}

	private function metadata(string $token): array
	{
		// A shared calendar need not appear in the service account's calendar list.
		// Limit the response to metadata. No event items are requested.
		$path = rawurlencode($this->target->id) . '/events?' . http_build_query([
			'maxResults' => 1,
			'fields' => 'summary,timeZone,accessRole',
		]);
		$data = GoogleHttp::calendarGet($path, $token);
		$role = $data['accessRole'] ?? null;
		if (!in_array($role, ['none', 'freeBusyReader', 'reader', 'writer', 'owner'], true)) {
			throw new RuntimeException('Google did not return a recognised calendar access role.');
		}
		return [
			'name' => $data['summary'] ?? '',
			'timezone' => $data['timeZone'] ?? '',
			'role' => $role,
			'canEdit' => in_array($role, ['writer', 'owner'], true),
		];
	}

	private function verifiedToken(bool $readOnly = false): string
	{
		$token = $readOnly ? $this->account->readOnlyToken() : $this->account->eventToken();
		$this->verifyAccess($token);
		return $token;
	}

	private function verifyAccess(string $token): void
	{
		$info = $this->metadata($token);
		if ($info['name'] !== $this->target->name || !$info['canEdit']) {
			throw new RuntimeException('Check the calendar name and access role.');
		}
	}

	public function link(int $id, string $storedId): ?string
	{
		$legacy = $this->target->generation($id, $storedId) === null;
		$token = $this->verifiedToken(readOnly: true);
		$current = $this->lookup($token, $id, $storedId, $legacy);
		$link = $current['htmlLink'] ?? '';
		return preg_match('~^https://(?:www\.google\.com/calendar/event|calendar\.google\.com/calendar/[^?#]*)\?~D', $link)
			? $link : null;
	}

	public function delete(int $id, string $storedId): void
	{
		$legacy = $this->target->generation($id, $storedId) === null;
		$token = $this->verifiedToken();
		$current = $this->lookup($token, $id, $storedId, $legacy);
		if ($current !== null) {
			// A single choir event must never remove a whole recurring series.
			if (!empty($current['recurrence']) || !in_array($current['status'] ?? null, ['confirmed', 'tentative'], true)) {
				throw new RuntimeException('Expected a single active Calendar event.');
			}
			$path = rawurlencode($this->target->id) . '/events/' . rawurlencode($storedId);
			try {
				GoogleHttp::deleteEvent($path, $token, $current['etag']);
				return;
			} catch (RuntimeException $error) {
				// Another writer may have removed it after the lookup. Never repeat DELETE.
				if (!in_array($error->getCode(), [404, 410], true)) throw $error;
				if ($this->lookup($token, $id, $storedId, $legacy) !== null) throw $error;
			}
		}
		// A 404 can also mean the service account lost access during the lookup.
		$this->verifyAccess($token);
	}

	public function sync(int $id, ?string $storedId, array $entry, ?string $recreate = null): string
	{
		if ($recreate !== null && $recreate !== $storedId) {
			throw new RuntimeException('The calendar mapping changed. Retry sync.');
		}
		$generation = $storedId === null ? 0 : $this->target->generation($id, $storedId);
		$token = $this->verifiedToken();
		if ($storedId !== null) {
			// Recheck on confirmation. A restored entry should be updated in place.
			$current = $this->lookup($token, $id, $storedId, $generation === null);
			if ($current !== null) {
				return $this->update($token, $storedId, $entry, $current);
			}
			if ($recreate === null) throw new MissingCalendarEvent($storedId);
			$generation = ($generation ?? 0) + 1;
		}

		$eventId = $this->target->eventId($id, $generation);
		$path = rawurlencode($this->target->id) . '/events';
		try {
			$result = GoogleHttp::writeEvent($path, $token, $entry + [
				'id' => $eventId,
				'extendedProperties' => ['private' => ['choirEventId' => (string) $id]],
			]);
		} catch (RuntimeException $error) {
			// A previous insert or recreation may have succeeded before a timeout.
			if ($error->getCode() !== 409) throw $error;
			$current = $this->lookup($token, $id, $eventId);
			if ($current === null) throw $error;
			return $this->update($token, $eventId, $entry, $current);
		}
		return $this->confirmedId($result, $eventId);
	}

	// Only an event-specific lookup on the verified calendar can report absence.
	private function lookup(string $token, int $id, string $eventId, bool $legacy = false): ?array
	{
		$path = rawurlencode($this->target->id) . '/events/' . rawurlencode($eventId);
		try {
			$current = GoogleHttp::calendarGet($path . '?fields=id,status,etag,extendedProperties,htmlLink,recurrence', $token);
		} catch (RuntimeException $error) {
			if (in_array($error->getCode(), [404, 410], true)) return null;
			throw $error;
		}
		if (($current['id'] ?? null) !== $eventId) throw new RuntimeException('Unexpected calendar event.');
		$owner = $current['extendedProperties']['private']['choirEventId'] ?? null;
		if ($owner !== null && $owner !== (string) $id) {
			throw new RuntimeException('Calendar event ownership mismatch.');
		}
		if (($current['status'] ?? null) === 'cancelled') return null;
		// Only pre-existing live mappings may lack the site's private marker.
		// Never relax this check on a 409 recovery for a new insert.
		if ((!$legacy && $owner === null) || empty($current['etag'])) {
			throw new RuntimeException('Cannot confirm ownership of this calendar event.');
		}
		return $current;
	}

	private function update(string $token, string $eventId, array $entry, array $current): string
	{
		$path = rawurlencode($this->target->id) . '/events/' . rawurlencode($eventId);
		$result = GoogleHttp::writeEvent($path, $token, $entry, $current['etag']);
		return $this->confirmedId($result, $eventId);
	}

	private function confirmedId(array $result, string $eventId): string
	{
		if (($result['id'] ?? null) !== $eventId || ($result['status'] ?? null) === 'cancelled') {
			throw new RuntimeException('Google did not confirm the expected event.');
		}
		return $eventId;
	}
}
