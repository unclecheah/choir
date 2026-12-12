<?php

declare(strict_types=1);

namespace Choir\Auth;

final class AuthMigration
{
	public function __construct(private readonly \PDO $database)
	{
	}

	public function apply(string $schemaPath): void
	{
		$schema = file_get_contents($schemaPath);
		if ($schema === false) {
			throw new \RuntimeException('Could not read the authentication schema.');
		}
		$store = new AuthStore($this->database);
		$lock = 'choir-auth-' . substr(hash('sha256', $this->database->query('SELECT DATABASE()')->fetchColumn()), 0, 40);
		if ((int) $store->query('SELECT GET_LOCK(?, 5)', [$lock])->fetchColumn() !== 1) {
			throw new \RuntimeException('Another authentication migration is already running.');
		}

		try {
			$tables = $this->database->query(
				"SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()
				 AND TABLE_NAME IN ('users', 'auth_users')",
			)->fetchAll(\PDO::FETCH_COLUMN);
			if (count($tables) === 2) {
				throw new \RuntimeException('Both users and auth_users exist. Reconcile them before migrating.');
			}
			if ($tables) {
				$table = $tables[0];
				$this->checkUsers($table);
				if ($table === 'users') {
					$this->database->exec('RENAME TABLE users TO auth_users');
				}
				foreach (['username', 'email'] as $column) {
					$index = $store->query(
						"SELECT 1 FROM information_schema.STATISTICS
						 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'auth_users' AND NON_UNIQUE = 0
						 GROUP BY INDEX_NAME HAVING COUNT(*) = 1 AND MAX(COLUMN_NAME) = ?
						 AND MAX(CASE WHEN SUB_PART IS NULL THEN 0 ELSE 1 END) = 0 LIMIT 1",
						[$column],
					)->fetchColumn();
					if (!$index) {
						$this->database->exec("ALTER TABLE auth_users ADD UNIQUE KEY auth_users_{$column}_unique ($column)");
					}
				}
			}
			foreach (array_filter(array_map('trim', explode(';', $schema))) as $statement) {
				$this->database->exec($statement);
			}
		} finally {
			$store->query('SELECT RELEASE_LOCK(?)', [$lock]);
		}
	}

	private function checkUsers(string $table): void
	{
		$this->database->query(
			"SELECT id, username, display_name, email, password_hash, email_verified_at, status, role,
			 created_at, updated_at, last_login_at FROM $table LIMIT 0",
		);
		foreach (['username', 'email'] as $column) {
			if ($this->database->query("SELECT 1 FROM $table GROUP BY $column HAVING COUNT(*) > 1 LIMIT 1")->fetchColumn()) {
				throw new \RuntimeException("Resolve duplicate $column values before migrating.");
			}
		}
		$collision = $this->database->query(
			"SELECT 1 FROM $table AS u JOIN $table AS e ON e.email = u.username WHERE e.id <> u.id LIMIT 1",
		)->fetchColumn();
		if ($collision) {
			throw new \RuntimeException('A username matches the email of a different account. Resolve the collision before migrating.');
		}
	}
}
