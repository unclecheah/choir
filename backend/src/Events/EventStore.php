<?php

declare(strict_types=1);

namespace Choir\Events;

use DateTimeImmutable;
use DateTimeZone;
use PDO;

final class EventStore
{
	public const TIMEZONE = 'Asia/Singapore';

	public function __construct(private readonly PDO $database)
	{
	}

	public function upcoming(string $from, array $colourRules, int $limit): array
	{
		$query = $this->database->prepare(
			'SELECT id, title, `timestamp` FROM events WHERE `timestamp` >= ? ORDER BY `timestamp`, id LIMIT ?'
		);
		$query->bindValue(1, $from . ' 00:00:00');
		$query->bindValue(2, $limit, PDO::PARAM_INT);
		$query->execute();
		$events = [];
		foreach ($query as $row) {
			$startsAt = new DateTimeImmutable($row['timestamp'], new DateTimeZone(self::TIMEZONE));
			$events[] = [
				'id' => (int) $row['id'],
				'title' => $row['title'],
				'startsAt' => $startsAt->format(DATE_ATOM),
				'colour' => $this->colour($row['title'] ?? '', $colourRules),
			];
		}
		return $events;
	}
	public function detail(int $id): ?array
	{
		$query = $this->database->prepare('SELECT note, `timestamp` FROM events WHERE id = ?');
		$query->execute([$id]);
		$event = $query->fetch();
		if (!$event) {
			return null;
		}

		$roles = $this->database->prepare('SELECT role, person FROM roles WHERE eventid = ? ORDER BY id');
		$roles->execute([$id]);
		$hymns = $this->database->prepare('SELECT hymntype AS type, hymn AS title FROM hymns WHERE eventid = ? ORDER BY id');
		$hymns->execute([$id]);
		return [
			'note' => $event['note'],
			'date' => $event['timestamp'] === null ? null : substr($event['timestamp'], 0, 10),
			'roles' => $roles->fetchAll(),
			'hymns' => $hymns->fetchAll(),
		];
	}

	private function colour(string $title, array $rules): string
	{
		foreach ($rules as $rule) {
			$colour = $rule['clr'] ?? null;
			$matches = $rule['evt'] ?? null;
			if (!is_string($colour) || !is_array($matches)) {
				continue;
			}
			foreach ($matches as $match) {
				if (is_string($match) && stripos($title, $match) !== false) {
					return $colour;
				}
			}
		}
		return 'green';
	}
}
