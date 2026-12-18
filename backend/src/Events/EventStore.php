<?php

declare(strict_types=1);

namespace Choir\Events;

use Choir\Auth\AuthProblem;
use DateTimeImmutable;
use DateTimeZone;
use PDO;
use Throwable;

final class EventStore
{
	public const TIMEZONE = 'Asia/Singapore';

	public function __construct(private readonly PDO $database)
	{
	}

	public function upcoming(string $from, array $colourRules, int $limit, ?int $include = null): array
	{
		$query = $this->database->prepare(
			'SELECT id, title, `timestamp` FROM events WHERE `timestamp` >= ? ORDER BY `timestamp`, id LIMIT ?'
		);
		$query->bindValue(1, $from . ' 00:00:00');
		$query->bindValue(2, $limit, PDO::PARAM_INT);
		$query->execute();
		$rows = $query->fetchAll();
		// A busy date can put the saved event beyond the configured list limit.
		if ($include !== null && count($rows) === $limit && !in_array($include, array_column($rows, 'id'))) {
			$target = $this->database->prepare('SELECT id, title, `timestamp` FROM events WHERE id = ? AND DATE(`timestamp`) = ?');
			$target->execute([$include, $from]);
			if ($saved = $target->fetch()) {
				$rows[$limit - 1] = $saved;
			}
		}
		$events = [];
		foreach ($rows as $row) {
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

		return [
			'note' => $event['note'],
			'date' => $event['timestamp'] === null ? null : substr($event['timestamp'], 0, 10),
		] + $this->rows($id);
	}

	public function editor(int $id): ?array
	{
		return $this->transaction(fn() => $this->readEditor($id));
	}

	private function readEditor(int $id, bool $lock = false): ?array
	{
		$sql = 'SELECT id, title, `timestamp`, note, gcalid, updated FROM events WHERE id = ?';
		$query = $this->database->prepare($sql . ($lock ? ' FOR UPDATE' : ''));
		$query->execute([$id]);
		$event = $query->fetch();
		if (!$event) return null;

		$event['id'] = (int) $event['id'];
		$event['date'] = $event['timestamp'] === null ? null : substr($event['timestamp'], 0, 10);
		$event['time'] = $event['timestamp'] === null ? null : substr($event['timestamp'], 11, 8);
		unset($event['timestamp']);
		$event += $this->rows($id, editor: true, lock: $lock);
		// DATETIME has second precision. Include ordered children and hidden metadata too.
		$content = $event;
		unset($content['gcalid']);
		$event['revision'] = hash('sha256', json_encode($content, JSON_THROW_ON_ERROR));
		return $event;
	}

	public function checkCalendarMapping(int $id, string $storedId): void
	{
		// Legacy entries have no ownership marker. Never modify a shared mapping.
		$query = $this->database->prepare('SELECT 1 FROM events WHERE BINARY gcalid = ? AND id <> ? LIMIT 1');
		$query->execute([$storedId, $id]);
		if ($query->fetchColumn()) throw new AuthProblem(409, 'Another event shares this Calendar entry. Check the links before continuing.');
	}

	private function withEventLock(int $id, callable $work): mixed
	{
		// Edits, sync, deletion and score generation share the same per-event lock.
		$lock = 'choir-calendar-' . $id;
		$query = $this->database->prepare('SELECT GET_LOCK(?, 5)');
		$query->execute([$lock]);
		if ((int) $query->fetchColumn() !== 1) {
			throw new AuthProblem(409, 'This event is busy. Please try again.');
		}
		try {
			return $work();
		} finally {
			$this->database->prepare('SELECT RELEASE_LOCK(?)')->execute([$lock]);
		}
	}

	public function withReviewedEvent(int $id, string $revision, callable $work): array
	{
		return $this->withEventLock($id, function () use ($id, $revision, $work) {
			$current = $this->editor($id);
			if (!$current || $current['revision'] !== $revision) {
				throw new AuthProblem(409, 'This event changed or was removed. Copy any edits you need, then reopen Combine Hymns.');
			}
			// Keep the advisory lock through publication without a long-running SQL transaction.
			return $work();
		});
	}

	public function syncCalendar(int $id, callable $sync): void
	{
		$this->withEventLock($id, function () use ($id, $sync) {
			// A second administrator may have saved a newer version while we waited.
			$current = $this->editor($id);
			if (!$current) throw new \RuntimeException('Event no longer exists.');
			if ($current['gcalid']) $this->checkCalendarMapping($id, $current['gcalid']);
			$calendarId = $sync($current);
			if ($calendarId !== $current['gcalid']) {
				$update = $this->database->prepare(
					'UPDATE events SET gcalid = ? WHERE id = ? AND BINARY gcalid <=> ?'
				);
				$update->execute([$calendarId, $id, $current['gcalid']]);
				if ($update->rowCount() !== 1) throw new \RuntimeException('Calendar mapping changed.');
			}
		});
	}

	public function delete(int $id, string $revision, ?string $calendarId, ?callable $removeCalendarEntry = null): void
	{
		if ($id < 1 || $id > 2147483647 || !preg_match('/^[a-f0-9]{64}$/D', $revision)) {
			throw new AuthProblem(400, 'Invalid event ID or revision. Reopen the event.');
		}

		$this->withEventLock($id, function () use ($id, $revision, $calendarId, $removeCalendarEntry) {
			if ($calendarId !== null && $calendarId !== '') {
				$this->transaction(fn() => $this->checkDeletion($id, $revision, $calendarId));
				// Only confirmed removal or verified absence may authorise the local delete.
				// Never keep a MySQL transaction open while contacting Google.
				if (!$removeCalendarEntry || $removeCalendarEntry($id, $calendarId) !== true) {
					throw new AuthProblem(409, 'Could not confirm removal of the linked Calendar entry.');
				}
			}

			$this->transaction(function () use ($id, $revision, $calendarId) {
				$this->checkDeletion($id, $revision, $calendarId);
				$this->deleteRows($id);
				$parent = $this->database->prepare('DELETE FROM events WHERE id = ?');
				$parent->execute([$id]);
				if ($parent->rowCount() !== 1) throw new \RuntimeException('Expected to delete one event.');
			});
		});
	}

	private function checkDeletion(int $id, string $revision, ?string $calendarId): void
	{
		$current = $this->readEditor($id, lock: true);
		// Calendar sync changes gcalid independently of the editor revision.
		if (!$current || $current['revision'] !== $revision || $current['gcalid'] !== $calendarId) {
			throw new AuthProblem(409, 'This event or its Calendar link changed or was removed. Refresh and review it again.');
		}
		if ($calendarId !== null && $calendarId !== '') $this->checkCalendarMapping($id, $calendarId);
	}

	private function deleteRows(int $id): void
	{
		$this->database->prepare('DELETE FROM roles WHERE eventid = ?')->execute([$id]);
		$this->database->prepare('DELETE FROM hymns WHERE eventid = ?')->execute([$id]);
	}

	public function save(array $draft): array
	{
		$write = function () use ($draft) {
			$id = $draft['id'];
			$books = [];
			if ($id !== null) {
				$current = $this->readEditor($id, lock: true);
				if (!$current || $current['revision'] !== $draft['revision']) {
					throw new AuthProblem(409, 'This event changed or was removed. Copy any edits you need, then reopen the event.');
				}
				$books = array_column($current['hymns'], 'book', 'id');
			}
			foreach ($draft['hymns'] as [, , $original]) {
				if ($original !== null && !array_key_exists($original, $books)) {
					throw new AuthProblem(422, 'A hymn row does not belong to this event.');
				}
			}

			$updated = new DateTimeImmutable('now', new DateTimeZone(self::TIMEZONE));
			$values = [
				$draft['title'], $draft['date'] . ' ' . $draft['time'],
				$draft['note'] === '' ? null : $draft['note'], $updated->format('Y-m-d H:i:s'),
			];
			if ($id === null) {
				$this->database->prepare('INSERT INTO events (title, `timestamp`, note, updated) VALUES (?, ?, ?, ?)')
					->execute($values);
				$id = (int) $this->database->lastInsertId();
				if ($id < 1) {
					throw new \RuntimeException('An automatic event ID was not allocated.');
				}
			} else {
				$this->database->prepare('UPDATE events SET title = ?, `timestamp` = ?, note = ?, updated = ? WHERE id = ?')
					->execute([...$values, $id]);
				$this->deleteRows($id);
			}

			$roles = $this->database->prepare('INSERT INTO roles (eventid, id, role, person) VALUES (?, ?, ?, ?)');
			foreach ($draft['roles'] as $index => [$role, $person]) {
				$roles->execute([$id, $index + 1, $role, $person === '' ? null : $person]);
			}
			$hymns = $this->database->prepare('INSERT INTO hymns (eventid, id, hymntype, hymn, book) VALUES (?, ?, ?, ?, ?)');
			foreach ($draft['hymns'] as $index => [$type, $title, $original]) {
				$hymns->execute([$id, $index + 1, $type, $title === '' ? null : $title, $books[$original] ?? null]);
			}
			return ['id' => $id, 'date' => $draft['date']];
		};
		if ($draft['id'] === null) return $this->transaction($write);
		return $this->withEventLock($draft['id'], fn() => $this->transaction($write));
	}

	private function transaction(callable $work): mixed
	{
		$this->database->beginTransaction();
		try {
			$result = $work();
			$this->database->commit();
			return $result;
		} catch (Throwable $error) {
			if ($this->database->inTransaction()) {
				$this->database->rollBack();
			}
			throw $error;
		}
	}

	private function rows(int $id, bool $editor = false, bool $lock = false): array
	{
		$roleFields = $editor ? 'id, role, person' : 'role, person';
		$hymnFields = $editor ? 'id, book, hymntype AS type, hymn AS title' : 'hymntype AS type, hymn AS title';
		$suffix = $lock ? ' FOR UPDATE' : '';
		$roles = $this->database->prepare("SELECT $roleFields FROM roles WHERE eventid = ? ORDER BY id$suffix");
		$roles->execute([$id]);
		$hymns = $this->database->prepare("SELECT $hymnFields FROM hymns WHERE eventid = ? ORDER BY id$suffix");
		$hymns->execute([$id]);
		return ['roles' => $roles->fetchAll(), 'hymns' => $hymns->fetchAll()];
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
