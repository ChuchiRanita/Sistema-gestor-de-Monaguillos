<?php

declare(strict_types=1);

namespace App\Infrastructure\Database;

use PDO;
use RuntimeException;
use Throwable;

final class MigrationRunner
{
    public function __construct(private readonly string $directory)
    {
    }

    /**
     * @return list<string> Migration filenames applied by this run.
     */
    public function migrate(PDO $connection): array
    {
        $connection->exec(
            'CREATE TABLE IF NOT EXISTS schema_migrations ('
            . 'migration_name VARCHAR(190) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, '
            . 'checksum CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, '
            . 'executed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, '
            . 'PRIMARY KEY (migration_name)'
            . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
        );

        $appliedMigrations = $this->loadAppliedMigrations($connection);
        $migrationFiles = $this->migrationFiles();
        $knownMigrationNames = array_map(
            static fn (string $path): string => basename($path),
            $migrationFiles,
        );
        $unknownMigrations = array_diff(array_keys($appliedMigrations), $knownMigrationNames);

        if ($unknownMigrations !== []) {
            throw new RuntimeException('The database contains an unknown applied migration.');
        }

        $pendingMigrationFound = false;
        $executed = [];

        foreach ($migrationFiles as $path) {
            $name = basename($path);
            $checksum = hash_file('sha256', $path);

            if ($checksum === false) {
                throw new RuntimeException('Unable to calculate a migration checksum.');
            }

            if (isset($appliedMigrations[$name])) {
                if ($pendingMigrationFound) {
                    throw new RuntimeException('Applied migrations are out of sequence.');
                }

                if (!hash_equals($appliedMigrations[$name], $checksum)) {
                    throw new RuntimeException('An applied migration has been modified.');
                }

                continue;
            }

            $pendingMigrationFound = true;
            $sql = file_get_contents($path);

            if ($sql === false) {
                throw new RuntimeException('Unable to read a migration file.');
            }

            $statements = $this->splitStatements($sql);

            if ($statements === []) {
                throw new RuntimeException('A migration file contains no SQL statements.');
            }

            $transactional = $this->isTransactional($statements);

            if ($transactional) {
                $connection->beginTransaction();
            }

            try {
                foreach ($statements as $statement) {
                    $connection->exec($statement);
                }

                $insert = $connection->prepare(
                    'INSERT INTO schema_migrations (migration_name, checksum) VALUES (:name, :checksum)',
                );
                $insert->execute([
                    'name' => $name,
                    'checksum' => $checksum,
                ]);

                if ($transactional) {
                    $connection->commit();
                }
            } catch (Throwable $exception) {
                if ($transactional && $connection->inTransaction()) {
                    $connection->rollBack();
                }

                throw $exception;
            }

            $executed[] = $name;
        }

        return $executed;
    }

    /**
     * @return array{current: bool, pending: int}
     */
    public function status(PDO $connection): array
    {
        $migrationFiles = $this->migrationFiles();

        if (!$this->trackingTableExists($connection)) {
            return [
                'current' => $migrationFiles === [],
                'pending' => count($migrationFiles),
            ];
        }

        $appliedMigrations = $this->loadAppliedMigrations($connection);
        $pending = 0;
        $current = true;
        $knownMigrationNames = [];

        foreach ($migrationFiles as $path) {
            $name = basename($path);
            $knownMigrationNames[] = $name;
            $checksum = hash_file('sha256', $path);

            if ($checksum === false || !isset($appliedMigrations[$name])) {
                $pending++;
                $current = false;
                continue;
            }

            if (!hash_equals($appliedMigrations[$name], $checksum)) {
                $current = false;
            }
        }

        if (array_diff(array_keys($appliedMigrations), $knownMigrationNames) !== []) {
            $current = false;
        }

        return [
            'current' => $current,
            'pending' => $pending,
        ];
    }

    /**
     * @return array<string, string>
     */
    private function loadAppliedMigrations(PDO $connection): array
    {
        $rows = $connection->query(
            'SELECT migration_name, checksum FROM schema_migrations ORDER BY migration_name',
        )->fetchAll();
        $migrations = [];

        foreach ($rows as $row) {
            $migrations[(string) $row['migration_name']] = (string) $row['checksum'];
        }

        return $migrations;
    }

    private function trackingTableExists(PDO $connection): bool
    {
        $statement = $connection->prepare(
            'SELECT COUNT(*) FROM information_schema.tables '
            . 'WHERE table_schema = DATABASE() AND table_name = :table_name',
        );
        $statement->execute(['table_name' => 'schema_migrations']);

        return (int) $statement->fetchColumn() > 0;
    }

    /**
     * @return list<string>
     */
    private function migrationFiles(): array
    {
        $files = glob($this->directory . DIRECTORY_SEPARATOR . '*.sql');

        if ($files === false) {
            throw new RuntimeException('Unable to list migration files.');
        }

        sort($files, SORT_STRING);

        foreach ($files as $file) {
            if (!preg_match('/^\d{12}_[a-z0-9_]+\.sql$/', basename($file))) {
                throw new RuntimeException('A migration filename does not follow the required format.');
            }
        }

        return $files;
    }

    /**
     * Migration files in this project keep semicolons only as statement terminators.
     *
     * @return list<string>
     */
    private function splitStatements(string $sql): array
    {
        $statements = [];

        foreach (explode(';', $sql) as $statement) {
            $statement = trim($statement);

            if ($statement !== '') {
                $statements[] = $statement;
            }
        }

        return $statements;
    }

    /**
     * MySQL and MariaDB implicitly commit schema-changing statements.
     *
     * @param list<string> $statements
     */
    private function isTransactional(array $statements): bool
    {
        foreach ($statements as $statement) {
            if (preg_match('/^\s*(CREATE|ALTER|DROP|TRUNCATE|RENAME|GRANT|REVOKE)\b/i', $statement)) {
                return false;
            }
        }

        return true;
    }
}
