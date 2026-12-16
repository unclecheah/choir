<?php

declare(strict_types=1);

namespace Choir\Calendar;

use RuntimeException;

final class CalendarTarget
{
	public readonly string $id;
	public readonly string $name;
	private readonly bool $live;

	public function __construct(array $config)
	{
		$this->live = match ($config['mode'] ?? '') {
			'test' => false,
			'live' => true,
			default => throw new RuntimeException('Calendar sync is disabled.'),
		};
		$production = trim($config['calendar_id'] ?? '');
		$test = trim($config['test_calendar_id'] ?? '');
		$this->id = $this->live ? $production : $test;
		if ($this->id === '' || $production === '' || strcasecmp($production, $test) === 0) {
			throw new RuntimeException('Set distinct production and test calendar IDs.');
		}
		$this->name = $this->live ? 'Christus Dominus' : 'Christus Dominus – Test';
	}

	public function eventId(int $id, int $generation): string
	{
		if ($id < 1 || $generation < 0 || $generation > 999999) {
			throw new RuntimeException('Invalid calendar event number.');
		}
		// Preserve Stage 8C test IDs. Live IDs and replacements have separate
		// prefixes. All formats retain the full local INT and fit CHAR(30).
		$hash = hash('sha256', ($this->live ? 'choir-live-v1:' : 'choir-test-v1:') . $this->id);
		if ($generation === 0) {
			$prefix = $this->live ? 'p' . substr($hash, 0, 19) : substr($hash, 0, 20);
		} else {
			$prefix = ($this->live ? 's' : 'r') . substr($hash, 0, 13) . sprintf('%06d', $generation);
		}
		return $prefix . sprintf('%010d', $id);
	}

	// A null generation denotes a Google-issued ID already stored by the legacy site.
	public function generation(int $id, string $storedId): ?int
	{
		$generation = str_starts_with($storedId, $this->live ? 's' : 'r') ? (int) substr($storedId, 14, 6) : 0;
		if ($storedId === $this->eventId($id, $generation)) return $generation;

		// Never fall back to legacy handling for a generated ID from another
		// environment, calendar or local event.
		$generated = preg_match('/^(?:[a-f0-9]{20}|p[a-f0-9]{19}|[rs][a-f0-9]{13}[0-9]{6})[0-9]{10}$/D', $storedId);
		if ($this->live && !$generated && self::validStoredId($storedId)) return null;
		throw new RuntimeException('This mapping is outside the selected calendar.');
	}

	public static function validStoredId(string $id): bool
	{
		return preg_match('/^[a-zA-Z0-9_-]{1,30}$/D', $id) === 1;
	}
}
