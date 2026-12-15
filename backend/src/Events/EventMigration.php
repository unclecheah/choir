<?php

declare(strict_types=1);

namespace Choir\Events;

use PDO;
use RuntimeException;

final class EventMigration
{
	private const COLUMNS = [
		'events' => [
			'id' => 'int', 'title' => 'char(120)', 'timestamp' => 'datetime',
			'note' => 'varchar(1024)', 'gcalid' => 'char(30)', 'updated' => 'datetime',
		],
		'roles' => [
			'eventid' => 'int', 'id' => 'int', 'role' => 'char(64)', 'person' => 'char(64)',
		],
		'hymns' => [
			'eventid' => 'int', 'id' => 'int', 'hymntype' => 'char(32)', 'book' => 'char(32)', 'hymn' => 'char(255)',
		],
	];

	public function __construct(private readonly PDO $database)
	{
	}

	public function check(): array
	{
		$changes = [];
		$counts = [];
		foreach (self::COLUMNS as $table => $expected) {
			$columns = $this->columns($table, $expected);
			$primary = $this->primaryKey($table);
			$counts[$table] = $this->countRows($table);
			if ($table === 'events') {
				if ($primary !== ['id']) {
					throw new RuntimeException('Expected events.id as the primary key.');
				}
				if ($this->countRows('events WHERE id <= 0 OR id = 2147483647')) {
					throw new RuntimeException('Review event IDs before enabling automatic allocation.');
				}
				if ($columns['id']['Extra'] !== 'auto_increment') {
					if ($columns['id']['Default'] !== null || $columns['id']['Comment'] !== '') {
						throw new RuntimeException('Review the custom default or comment on events.id.');
					}
					$changes[] = 'ALTER TABLE events MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT';
				}
				continue;
			}

			if ($primary && $primary !== ['eventid', 'id']) {
				throw new RuntimeException("Unexpected primary key on $table. Existing keys will not be replaced.");
			}
			if (!$primary) {
				$duplicate = $this->database->query(
					"SELECT eventid, id FROM $table GROUP BY eventid, id HAVING COUNT(*) > 1 LIMIT 1"
				)->fetch();
				if ($duplicate) {
					throw new RuntimeException("Duplicate $table position {$duplicate['id']} in event {$duplicate['eventid']}.");
				}
				$changes[] = "ALTER TABLE $table ADD PRIMARY KEY (eventid, id)";
			}
			$orphans = $this->countRows("$table AS r LEFT JOIN events AS e ON e.id = r.eventid WHERE e.id IS NULL");
			if ($orphans) {
				throw new RuntimeException("$orphans rows in $table have no matching event.");
			}
		}

		$warnings = [
			'Events missing a title or start' => $this->countRows("events WHERE COALESCE(TRIM(title), '') = '' OR `timestamp` IS NULL"),
			'People without a role' => $this->countRows("roles WHERE COALESCE(TRIM(role), '') = '' AND TRIM(person) <> ''"),
			'Hymn titles without a type' => $this->countRows("hymns WHERE COALESCE(TRIM(hymntype), '') = '' AND TRIM(hymn) <> ''"),
		];
		return ['counts' => $counts, 'warnings' => array_filter($warnings), 'changes' => $changes];
	}

	public function prepare(string $expectedDatabase): array
	{
		$name = $this->database->query('SELECT DATABASE()')->fetchColumn();
		if ($expectedDatabase === '' || $name !== $expectedDatabase) {
			throw new RuntimeException('The specified database does not match the connected database.');
		}
		$lock = 'choir-events-' . substr(hash('sha256', $name), 0, 40);
		$query = $this->database->prepare('SELECT GET_LOCK(?, 5)');
		$query->execute([$lock]);
		if ((int) $query->fetchColumn() !== 1) {
			throw new RuntimeException('Could not acquire the event migration lock.');
		}
		try {
			// ALTER TABLE commits independently. Check all three tables before the first change.
			$plan = $this->check();
			foreach ($plan['changes'] as $sql) {
				$this->database->exec($sql);
			}
			if ($plan['changes']) {
				$after = $this->check();
				if ($after['changes'] || $after['counts'] !== $plan['counts']) {
					throw new RuntimeException('Post-migration verification failed. Inspect the tables before continuing.');
				}
			}
			return $plan;
		} finally {
			$this->database->prepare('SELECT RELEASE_LOCK(?)')->execute([$lock]);
		}
	}

	private function columns(string $table, array $expected): array
	{
		$engine = $this->database->prepare(
			'SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?'
		);
		$engine->execute([$table]);
		if ($engine->fetchColumn() !== 'InnoDB') {
			throw new RuntimeException("Expected an existing InnoDB table named $table.");
		}
		$columns = array_column($this->database->query("SHOW FULL COLUMNS FROM $table")->fetchAll(), null, 'Field');
		foreach ($expected as $field => $type) {
			$column = $columns[$field] ?? null;
			$nullable = in_array($field, ['id', 'eventid', 'updated'], true) ? 'NO' : 'YES';
			$extra = $table === 'events' && $field === 'id' ? ['', 'auto_increment'] : [''];
			if (!$column || preg_replace('/^int\(\d+\)$/', 'int', $column['Type']) !== $type
				|| $column['Null'] !== $nullable || !in_array($column['Extra'], $extra, true)) {
				throw new RuntimeException("Unexpected definition for $table.$field. Review the schema before preparing.");
			}
		}
		return $columns;
	}

	private function primaryKey(string $table): array
	{
		$key = [];
		foreach ($this->database->query("SHOW INDEX FROM $table") as $index) {
			if ($index['Key_name'] === 'PRIMARY') {
				$key[$index['Seq_in_index']] = $index['Column_name'];
			} elseif (!$index['Non_unique']) {
				throw new RuntimeException("Review unique index {$index['Key_name']} on $table before preparing.");
			}
		}
		ksort($key);
		return array_values($key);
	}

	private function countRows(string $source): int
	{
		return (int) $this->database->query("SELECT COUNT(*) FROM $source")->fetchColumn();
	}
}
