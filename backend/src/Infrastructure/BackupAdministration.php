<?php

declare(strict_types=1);

namespace App\Infrastructure;

use App\Http\ApiException;
use App\Infrastructure\Database\MigrationRunner;
use App\Support\Uuid;
use PDO;
use Phar;
use PharData;
use RuntimeException;
use Throwable;

final class BackupAdministration
{
    private const FORMAT_VERSION = 1;
    private const MAX_BUILD_SECONDS = 110;

    private readonly string $backendRoot;
    private readonly string $backupDirectory;
    private readonly string $photoDirectory;
    private readonly string $migrationDirectory;
    private readonly string $publicDirectory;

    public function __construct(
        private readonly PDO $connection,
        string $backendRoot,
    ) {
        $this->backendRoot = rtrim($backendRoot, DIRECTORY_SEPARATOR);
        $this->backupDirectory = $this->backendRoot
            . DIRECTORY_SEPARATOR . 'storage'
            . DIRECTORY_SEPARATOR . 'backups';
        $this->photoDirectory = $this->backendRoot
            . DIRECTORY_SEPARATOR . 'storage'
            . DIRECTORY_SEPARATOR . 'monaguillos';
        $this->migrationDirectory = dirname($this->backendRoot)
            . DIRECTORY_SEPARATOR . 'database'
            . DIRECTORY_SEPARATOR . 'migrations';
        $this->publicDirectory = $this->backendRoot . DIRECTORY_SEPARATOR . 'public';
    }

    /**
     * @return list<array{
     *     id: string,
     *     createdAt: ?string,
     *     formatVersion: ?int,
     *     tableCount: ?int,
     *     photoCount: ?int,
     *     sizeBytes: ?int,
     *     sha256: ?string,
     *     schemaMigration: ?string,
     *     validationStatus: string
     * }>
     */
    public function list(): array
    {
        $this->ensureBackupDirectory();
        $items = [];

        foreach ($this->directoryEntries() as $name) {
            if (preg_match('/^backup-([0-9a-f-]{36})\.tar\.gz$/i', $name, $match) !== 1) {
                continue;
            }

            $id = strtolower($match[1]);

            if (!$this->isUuid($id)) {
                continue;
            }

            try {
                $items[] = $this->readManifest($id);
            } catch (Throwable) {
                $items[] = $this->invalidItem($id);
            }
        }

        usort(
            $items,
            static fn (array $left, array $right): int =>
                strcmp((string) $right['createdAt'], (string) $left['createdAt']),
        );

        return $items;
    }

    /**
     * @return array{
     *     id: string,
     *     createdAt: string,
     *     formatVersion: int,
     *     tableCount: int,
     *     photoCount: int,
     *     sizeBytes: int,
     *     sha256: string,
     *     schemaMigration: string,
     *     validationStatus: string
     * }
     */
    public function create(string $actorUserId): array
    {
        $this->ensureBackupDirectory();
        $this->assertArchiveSupport();
        $this->assertMigrationsCurrent();
        $this->assertNoUnsupportedDatabaseObjects();

        if (function_exists('set_time_limit')) {
            @set_time_limit(120);
        }

        $startedAt = microtime(true);
        $id = Uuid::v4();
        $workDirectory = $this->backupDirectory
            . DIRECTORY_SEPARATOR . '.work-' . $id;

        if (!@mkdir($workDirectory, 0700)) {
            throw new RuntimeException('Unable to create a private backup workspace.');
        }

        @chmod($workDirectory, 0700);
        $sqlPath = $workDirectory . DIRECTORY_SEPARATOR . 'database.sql';
        $tarPath = $workDirectory . DIRECTORY_SEPARATOR . 'backup.tar';
        $compressedPath = $tarPath . '.gz';
        $verificationTarPath = $workDirectory . DIRECTORY_SEPARATOR . 'backup.verify.tar';
        $archivePath = $this->archivePath($id);
        $manifestPath = $this->manifestPath($id);
        $published = false;

        try {
            $databaseInfo = $this->writeDatabaseDump($sqlPath, $startedAt);
            $photoPaths = $this->photoPaths($databaseInfo['photoKeys']);
            $manifest = [
                'backupId' => $id,
                'createdAt' => gmdate('Y-m-d\TH:i:s\Z'),
                'formatVersion' => self::FORMAT_VERSION,
                'tableCount' => $databaseInfo['tableCount'],
                'photoCount' => count($photoPaths),
                'schemaMigration' => $databaseInfo['schemaMigration'],
                'migrationCount' => $databaseInfo['migrationCount'],
            ];
            $this->buildArchive(
                $tarPath,
                $sqlPath,
                $manifest,
                $photoPaths,
                $startedAt,
            );
            $this->decompressGzip($compressedPath, $verificationTarPath, $startedAt);
            $originalTarHash = hash_file('sha256', $tarPath);
            $verificationTarHash = hash_file('sha256', $verificationTarPath);
            if (
                $originalTarHash === false
                || $verificationTarHash === false
                || !hash_equals($originalTarHash, $verificationTarHash)
            ) {
                throw new RuntimeException('The compressed backup did not pass integrity validation.');
            }
            $this->validateArchive($verificationTarPath, $manifest, $photoPaths);

            $sizeBytes = filesize($compressedPath);
            $sha256 = hash_file('sha256', $compressedPath);

            if ($sizeBytes === false || $sizeBytes < 1 || $sha256 === false) {
                throw new RuntimeException('Unable to verify the generated backup.');
            }

            $metadata = [
                'id' => $id,
                'createdAt' => $manifest['createdAt'],
                'formatVersion' => self::FORMAT_VERSION,
                'tableCount' => $manifest['tableCount'],
                'photoCount' => $manifest['photoCount'],
                'sizeBytes' => $sizeBytes,
                'sha256' => $sha256,
                'schemaMigration' => $manifest['schemaMigration'],
                'validationStatus' => 'valid',
            ];
            $this->writeManifest($workDirectory, $id, $metadata);

            if (!rename($compressedPath, $archivePath)) {
                throw new RuntimeException('Unable to publish the generated backup.');
            }
            if (!@chmod($archivePath, 0600)) {
                @unlink($archivePath);
                throw new RuntimeException('Unable to secure the generated backup.');
            }
            if (!rename(
                $workDirectory . DIRECTORY_SEPARATOR . 'backup-' . $id . '.json',
                $manifestPath,
            )) {
                @unlink($archivePath);
                throw new RuntimeException('Unable to publish the backup metadata.');
            }
            if (!@chmod($manifestPath, 0600)) {
                @unlink($archivePath);
                @unlink($manifestPath);
                throw new RuntimeException('Unable to secure the backup metadata.');
            }

            $published = true;
            $this->writeAuditEvent(
                $actorUserId,
                'backup.created',
                $id,
                null,
                [
                    'tableCount' => $metadata['tableCount'],
                    'photoCount' => $metadata['photoCount'],
                    'sizeBytes' => $metadata['sizeBytes'],
                ],
            );

            return $metadata;
        } catch (Throwable $exception) {
            if ($published) {
                @unlink($archivePath);
                @unlink($manifestPath);
            }

            throw $exception;
        } finally {
            $this->removeWorkDirectory($workDirectory);
        }
    }

    /**
     * @return array{path: string, fileName: string, sizeBytes: int}
     */
    public function prepareDownload(string $id, string $actorUserId): array
    {
        $this->assertValidId($id);
        $this->ensureBackupDirectory();
        $metadata = $this->readManifest($id);
        $path = $this->archivePath($id);

        if ($metadata['validationStatus'] !== 'valid' || is_link($path) || !is_file($path)) {
            throw new ApiException('El respaldo no está disponible o no pasó la validación.', 409);
        }

        $size = filesize($path);
        $hash = hash_file('sha256', $path);

        if (
            $size === false
            || $size !== $metadata['sizeBytes']
            || $hash === false
            || !hash_equals((string) $metadata['sha256'], $hash)
        ) {
            throw new ApiException('La integridad del respaldo no coincide; no se descargó.', 409);
        }

        $this->writeAuditEvent(
            $actorUserId,
            'backup.downloaded',
            $id,
            null,
            [
                'tableCount' => $metadata['tableCount'],
                'photoCount' => $metadata['photoCount'],
                'sizeBytes' => $metadata['sizeBytes'],
            ],
        );

        return [
            'path' => $path,
            'fileName' => 'respaldo-' . $id . '.tar.gz',
            'sizeBytes' => $size,
        ];
    }

    public function delete(string $id, string $actorUserId): void
    {
        $this->assertValidId($id);
        $this->ensureBackupDirectory();
        $archivePath = $this->archivePath($id);
        $manifestPath = $this->manifestPath($id);

        if (!file_exists($archivePath) && !file_exists($manifestPath)) {
            throw new ApiException('No se encontró el respaldo seleccionado.', 404);
        }

        $metadata = null;
        try {
            $metadata = $this->readManifest($id);
        } catch (Throwable) {
            $metadata = $this->invalidItem($id);
        }

        $quarantine = $this->backupDirectory
            . DIRECTORY_SEPARATOR . '.delete-' . $id . '-' . Uuid::v4();
        if (!@mkdir($quarantine, 0700)) {
            throw new RuntimeException('Unable to prepare a private backup deletion.');
        }
        @chmod($quarantine, 0700);

        $moved = [];
        try {
            foreach ([$archivePath, $manifestPath] as $path) {
                if (!file_exists($path)) {
                    continue;
                }
                if (is_link($path) || !is_file($path)) {
                    throw new RuntimeException('A backup entry is not a regular file.');
                }

                $destination = $quarantine . DIRECTORY_SEPARATOR . basename($path);
                if (!rename($path, $destination)) {
                    throw new RuntimeException('Unable to isolate the backup for deletion.');
                }
                $moved[$path] = $destination;
            }

            $this->writeAuditEvent(
                $actorUserId,
                'backup.deleted',
                $id,
                [
                    'tableCount' => $metadata['tableCount'] ?? null,
                    'photoCount' => $metadata['photoCount'] ?? null,
                    'sizeBytes' => $metadata['sizeBytes'] ?? null,
                ],
                null,
            );

            foreach ($moved as $path) {
                if (!unlink($path)) {
                    throw new RuntimeException('Unable to finish removing the private backup.');
                }
            }
            if (!rmdir($quarantine)) {
                throw new RuntimeException('Unable to finish removing the private backup.');
            }
        } catch (Throwable $exception) {
            foreach ($moved as $original => $isolated) {
                if (is_file($isolated) && !file_exists($original)) {
                    @rename($isolated, $original);
                }
            }
            if (is_dir($quarantine)) {
                @rmdir($quarantine);
            }

            throw $exception;
        }
    }

    public function recordManualRestore(string $id, string $actorUserId): void
    {
        $this->assertValidId($id);
        $this->ensureBackupDirectory();
        try {
            $this->readManifest($id);
        } catch (Throwable) {
            throw new ApiException(
                'El respaldo no está disponible o no pasó la validación.',
                409,
            );
        }
        $this->writeAuditEvent(
            $actorUserId,
            'backup.restore_recorded',
            $id,
            null,
            ['procedure' => 'manual', 'confirmation' => 'operator_attested'],
        );
    }

    /**
     * @return array{
     *     tableCount: int,
     *     photoKeys: list<string>,
     *     schemaMigration: string,
     *     migrationCount: int
     * }
     */
    private function writeDatabaseDump(string $path, float $startedAt): array
    {
        if (!defined('PDO::MYSQL_ATTR_USE_BUFFERED_QUERY')) {
            throw new ApiException('El servidor no permite exportar la base de forma gradual.', 503);
        }

        try {
            $this->connection->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, false);
        } catch (Throwable) {
            throw new ApiException('El servidor no permite exportar la base de forma gradual.', 503);
        }

        $this->connection->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
        $this->connection->beginTransaction();
        $handle = fopen($path, 'xb');

        if ($handle === false) {
            $this->connection->rollBack();
            throw new RuntimeException('Unable to create the SQL backup file.');
        }

        try {
            $tableStatement = $this->connection->query(
                "SELECT table_name, engine FROM information_schema.tables "
                . "WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' "
                . 'ORDER BY table_name',
            );
            $tableRows = $tableStatement->fetchAll(PDO::FETCH_ASSOC);
            $tableStatement->closeCursor();
            $tables = [];

            foreach ($tableRows as $row) {
                $row = array_change_key_case($row, CASE_LOWER);
                $name = (string) $row['table_name'];
                if (
                    preg_match('/^[A-Za-z0-9_]+$/', $name) !== 1
                    || strcasecmp((string) $row['engine'], 'InnoDB') !== 0
                ) {
                    throw new ApiException(
                        'La base contiene una tabla que no puede respaldarse de forma consistente.',
                        409,
                    );
                }
                $tables[] = $name;
            }

            if ($tables === []) {
                throw new ApiException('No se encontraron tablas para respaldar.', 409);
            }

            $definitions = [];
            $columnsByTable = [];
            foreach ($tables as $table) {
                $this->assertWithinTimeLimit($startedAt);
                $quotedTable = $this->quoteIdentifier($table);
                $definitionStatement = $this->connection->query('SHOW CREATE TABLE ' . $quotedTable);
                $definitionRow = $definitionStatement->fetch(PDO::FETCH_ASSOC);
                $definitionStatement->closeCursor();
                $createSql = is_array($definitionRow)
                    ? ($definitionRow['Create Table'] ?? array_values($definitionRow)[1] ?? null)
                    : null;
                if (!is_string($createSql) || !str_starts_with($createSql, 'CREATE TABLE')) {
                    throw new RuntimeException('Unable to read a table definition.');
                }
                $definitions[$table] = $createSql;

                $columnStatement = $this->connection->query('SHOW COLUMNS FROM ' . $quotedTable);
                $columnRows = $columnStatement->fetchAll(PDO::FETCH_ASSOC);
                $columnStatement->closeCursor();
                $columnsByTable[$table] = array_map(
                    static fn (array $column): string => (string) $column['Field'],
                    $columnRows,
                );
            }

            $this->writeAll($handle, "-- Coordinacion de monaguillos backup. Import only into an empty database.\n");
            $this->writeAll($handle, "SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n");
            foreach ($tables as $table) {
                $this->writeAll($handle, 'DROP TABLE IF EXISTS ' . $this->quoteIdentifier($table) . ";\n");
            }
            foreach ($tables as $table) {
                $this->writeAll($handle, $definitions[$table] . ";\n\n");
            }

            $photoKeys = [];
            foreach ($tables as $table) {
                $this->assertWithinTimeLimit($startedAt);
                $query = $this->connection->query(
                    'SELECT * FROM ' . $this->quoteIdentifier($table),
                );
                $columns = $columnsByTable[$table];
                $columnSql = implode(
                    ', ',
                    array_map(fn (string $column): string => $this->quoteIdentifier($column), $columns),
                );
                $prefix = 'INSERT INTO ' . $this->quoteIdentifier($table)
                    . ' (' . $columnSql . ') VALUES (';

                while (($values = $query->fetch(PDO::FETCH_NUM)) !== false) {
                    $this->assertWithinTimeLimit($startedAt);
                    $literals = [];
                    foreach ($values as $value) {
                        if ($value === null) {
                            $literals[] = 'NULL';
                            continue;
                        }
                        $quoted = $this->connection->quote((string) $value, PDO::PARAM_STR);
                        if ($quoted === false) {
                            throw new RuntimeException('Unable to encode a database value.');
                        }
                        $literals[] = $quoted;
                    }
                    $this->writeAll($handle, $prefix . implode(', ', $literals) . ");\n");

                    if ($table === 'monaguillos') {
                        $photoKeyIndex = array_search('photo_key', $columns, true);
                        $photoKey = $photoKeyIndex === false ? null : ($values[$photoKeyIndex] ?? null);
                        if (is_string($photoKey) && $photoKey !== '') {
                            $photoKeys[] = $photoKey;
                        }
                    }
                }
                $query->closeCursor();
            }

            $this->writeAll($handle, "SET FOREIGN_KEY_CHECKS=1;\n");
            if (!fflush($handle)) {
                throw new RuntimeException('Unable to flush the SQL backup file.');
            }
            fclose($handle);
            $handle = null;

            $migrationStatement = $this->connection->query(
                'SELECT migration_name FROM schema_migrations ORDER BY migration_name',
            );
            $migrationNames = array_map('strval', $migrationStatement->fetchAll(PDO::FETCH_COLUMN));
            $migrationStatement->closeCursor();
            $schemaMigration = $migrationNames === [] ? '' : (string) end($migrationNames);

            $this->connection->rollBack();

            return [
                'tableCount' => count($tables),
                'photoKeys' => array_values(array_unique($photoKeys)),
                'schemaMigration' => $schemaMigration,
                'migrationCount' => count($migrationNames),
            ];
        } catch (Throwable $exception) {
            if (is_resource($handle)) {
                fclose($handle);
            }
            if ($this->connection->inTransaction()) {
                $this->connection->rollBack();
            }
            throw $exception;
        }
    }

    /**
     * @param list<string> $photoKeys
     * @return list<string> Paths to regular UUID-named photo files.
     */
    private function photoPaths(array $photoKeys): array
    {
        $referenced = [];
        foreach ($photoKeys as $key) {
            if (!$this->isUuid($key)) {
                throw new ApiException('La base contiene una referencia de fotografía inválida.', 409);
            }
            $referenced[strtolower($key)] = true;
        }

        if (!is_dir($this->photoDirectory)) {
            if ($referenced !== []) {
                throw new ApiException('Falta una fotografía registrada; no se creó el respaldo.', 409);
            }
            return [];
        }
        if (is_link($this->photoDirectory)) {
            throw new ApiException('El almacenamiento privado de fotografías no es seguro.', 409);
        }

        $paths = [];
        foreach ($this->directoryEntries($this->photoDirectory) as $name) {
            if ($name === '.' || $name === '..') {
                continue;
            }
            if (!$this->isUuid($name)) {
                throw new ApiException(
                    'El almacenamiento contiene un archivo inesperado; no se creó el respaldo.',
                    409,
                );
            }

            $path = $this->photoDirectory . DIRECTORY_SEPARATOR . $name;
            if (is_link($path) || !is_file($path)) {
                throw new ApiException('El almacenamiento contiene una entrada no válida.', 409);
            }
            if (isset($referenced[strtolower($name)])) {
                unset($referenced[strtolower($name)]);
            }
            $paths[] = $path;
        }

        if ($referenced !== []) {
            throw new ApiException('Falta una fotografía registrada; no se creó el respaldo.', 409);
        }

        return $paths;
    }

    /**
     * @param array<string, mixed> $manifest
     * @param list<string> $photoPaths
     */
    private function buildArchive(
        string $tarPath,
        string $sqlPath,
        array $manifest,
        array $photoPaths,
        float $startedAt,
    ): void {
        $tar = new PharData($tarPath, 0, null, Phar::TAR);
        $tar->addFile($sqlPath, 'database.sql');
        $tar->addFromString(
            'manifest.json',
            json_encode($manifest, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES),
        );

        foreach ($photoPaths as $photoPath) {
            $this->assertWithinTimeLimit($startedAt);
            $tar->addFile($photoPath, 'photos/' . basename($photoPath));
        }

        $migrationFiles = glob($this->migrationDirectory . DIRECTORY_SEPARATOR . '*.sql');
        if ($migrationFiles === false || $migrationFiles === []) {
            throw new RuntimeException('Unable to locate the database migration files.');
        }
        sort($migrationFiles, SORT_STRING);
        foreach ($migrationFiles as $migrationPath) {
            $name = basename($migrationPath);
            if (preg_match('/^\d{12}_[a-z0-9_]+\.sql$/', $name) !== 1) {
                throw new RuntimeException('A migration filename is invalid.');
            }
            $tar->addFile($migrationPath, 'migrations/' . $name);
        }

        unset($tar);
        $compressed = (new PharData($tarPath))->compress(Phar::GZ);
        unset($compressed);

        if (!is_file($tarPath . '.gz')) {
            throw new RuntimeException('Unable to compress the backup archive.');
        }
    }

    /**
     * @param array<string, mixed> $manifest
     * @param list<string> $photoPaths
     */
    private function validateArchive(string $path, array $manifest, array $photoPaths): void
    {
        try {
            $archive = new PharData($path);
            foreach (['database.sql', 'manifest.json'] as $requiredEntry) {
                if (!isset($archive[$requiredEntry])) {
                    throw new RuntimeException('A required backup entry is missing.');
                }
            }
            $embeddedManifest = json_decode(
                $archive['manifest.json']->getContent(),
                true,
                16,
                JSON_THROW_ON_ERROR,
            );
            if (
                !is_array($embeddedManifest)
                || ($embeddedManifest['backupId'] ?? null) !== $manifest['backupId']
                || ($embeddedManifest['formatVersion'] ?? null) !== self::FORMAT_VERSION
                || ($embeddedManifest['tableCount'] ?? null) !== $manifest['tableCount']
                || ($embeddedManifest['photoCount'] ?? null) !== count($photoPaths)
                || ($embeddedManifest['schemaMigration'] ?? null) !== $manifest['schemaMigration']
                || ($embeddedManifest['migrationCount'] ?? null) !== $manifest['migrationCount']
            ) {
                throw new RuntimeException('The embedded backup metadata is invalid.');
            }

            $databaseEntry = $archive['database.sql'];
            if ($databaseEntry->getSize() < 1) {
                throw new RuntimeException('The SQL backup is empty.');
            }

            foreach ($photoPaths as $photoPath) {
                if (!isset($archive['photos/' . basename($photoPath)])) {
                    throw new RuntimeException('A photo is missing from the backup archive.');
                }
            }

            $migrationFiles = glob($this->migrationDirectory . DIRECTORY_SEPARATOR . '*.sql');
            if ($migrationFiles === false || count($migrationFiles) !== $manifest['migrationCount']) {
                throw new RuntimeException('The migration files in the backup are incomplete.');
            }
            foreach ($migrationFiles as $migrationPath) {
                if (!isset($archive['migrations/' . basename($migrationPath)])) {
                    throw new RuntimeException('A database migration is missing from the backup.');
                }
            }

            $sqlStream = $databaseEntry->openFile('r');
            $sqlHeader = $sqlStream->fread(128);
            $sqlStream = null;
            if (!is_string($sqlHeader) || !str_starts_with($sqlHeader, '-- Coordinacion de monaguillos backup.')) {
                throw new RuntimeException('The SQL backup header is invalid.');
            }
        } catch (Throwable $exception) {
            throw new RuntimeException('The generated backup did not pass validation.', 0, $exception);
        }
    }

    private function decompressGzip(string $sourcePath, string $destinationPath, float $startedAt): void
    {
        $source = @gzopen($sourcePath, 'rb');
        if (!is_resource($source)) {
            throw new RuntimeException('Unable to verify the compressed backup.');
        }

        $destination = @fopen($destinationPath, 'xb');
        if (!is_resource($destination)) {
            gzclose($source);
            throw new RuntimeException('Unable to prepare backup validation.');
        }

        $destinationClosed = false;
        $sourceClosed = false;
        $crc = hash_init('crc32b');
        $decompressedBytes = 0;
        try {
            while (!gzeof($source)) {
                $chunk = @gzread($source, 1024 * 1024);
                if ($chunk === false || ($chunk === '' && !gzeof($source))) {
                    throw new RuntimeException('The compressed backup could not be validated.');
                }

                $offset = 0;
                $length = strlen($chunk);
                hash_update($crc, $chunk);
                $decompressedBytes += $length;
                while ($offset < $length) {
                    $written = fwrite($destination, substr($chunk, $offset));
                    if ($written === false || $written === 0) {
                        throw new RuntimeException('Unable to write the backup validation file.');
                    }
                    $offset += $written;
                }

                $this->assertWithinTimeLimit($startedAt);
            }

            $rawGzip = @fopen($sourcePath, 'rb');
            if (!is_resource($rawGzip)) {
                throw new RuntimeException('Unable to verify the compressed backup.');
            }
            $size = filesize($sourcePath);
            $trailer = $size !== false && $size >= 18 && fseek($rawGzip, -8, SEEK_END) === 0
                ? fread($rawGzip, 8)
                : false;
            fclose($rawGzip);
            $expectedCrc = hash_final($crc, true);
            if (
                !is_string($trailer)
                || strlen($trailer) !== 8
                || !hash_equals(substr($trailer, 0, 4), strrev($expectedCrc))
                || !hash_equals(substr($trailer, 4, 4), pack('V', $decompressedBytes & 0xFFFFFFFF))
                || !fflush($destination)
            ) {
                throw new RuntimeException('The compressed backup did not pass integrity validation.');
            }

            $destinationClosed = fclose($destination);
            $sourceClosed = gzclose($source);
            if (!$destinationClosed || !$sourceClosed) {
                throw new RuntimeException('The compressed backup could not be finalized for validation.');
            }
        } finally {
            if (!$destinationClosed && is_resource($destination)) {
                fclose($destination);
            }
            if (!$sourceClosed && is_resource($source)) {
                gzclose($source);
            }
        }
    }

    /**
     * @param array<string, mixed> $metadata
     */
    private function writeManifest(string $workDirectory, string $id, array $metadata): void
    {
        $path = $workDirectory . DIRECTORY_SEPARATOR . 'backup-' . $id . '.json';
        $contents = json_encode(
            $metadata,
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
        );
        if (file_put_contents($path, $contents, LOCK_EX) !== strlen($contents)) {
            throw new RuntimeException('Unable to save private backup metadata.');
        }
    }

    /**
     * @return array{
     *     id: string,
     *     createdAt: ?string,
     *     formatVersion: ?int,
     *     tableCount: ?int,
     *     photoCount: ?int,
     *     sizeBytes: ?int,
     *     sha256: ?string,
     *     schemaMigration: ?string,
     *     validationStatus: string
     * }
     */
    private function readManifest(string $id): array
    {
        $this->assertValidId($id);
        $path = $this->manifestPath($id);
        $archivePath = $this->archivePath($id);

        if (
            is_link($path)
            || !is_file($path)
            || is_link($archivePath)
            || !is_file($archivePath)
        ) {
            throw new RuntimeException('Backup metadata or archive is missing.');
        }

        $contents = file_get_contents($path);
        if ($contents === false) {
            throw new RuntimeException('Unable to read backup metadata.');
        }
        $metadata = json_decode($contents, true, 16, JSON_THROW_ON_ERROR);

        if (
            !is_array($metadata)
            || ($metadata['id'] ?? null) !== $id
            || ($metadata['formatVersion'] ?? null) !== self::FORMAT_VERSION
            || !is_string($metadata['createdAt'] ?? null)
            || !is_int($metadata['tableCount'] ?? null)
            || !is_int($metadata['photoCount'] ?? null)
            || !is_int($metadata['sizeBytes'] ?? null)
            || !is_string($metadata['sha256'] ?? null)
            || preg_match('/^[0-9a-f]{64}$/', $metadata['sha256']) !== 1
            || !is_string($metadata['schemaMigration'] ?? null)
            || ($metadata['validationStatus'] ?? null) !== 'valid'
        ) {
            throw new RuntimeException('Backup metadata is invalid.');
        }

        return [
            'id' => $id,
            'createdAt' => $metadata['createdAt'],
            'formatVersion' => $metadata['formatVersion'],
            'tableCount' => $metadata['tableCount'],
            'photoCount' => $metadata['photoCount'],
            'sizeBytes' => $metadata['sizeBytes'],
            'sha256' => $metadata['sha256'],
            'schemaMigration' => $metadata['schemaMigration'],
            'validationStatus' => 'valid',
        ];
    }

    /**
     * @return array{
     *     id: string,
     *     createdAt: null,
     *     formatVersion: null,
     *     tableCount: null,
     *     photoCount: null,
     *     sizeBytes: null,
     *     sha256: null,
     *     schemaMigration: null,
     *     validationStatus: string
     * }
     */
    private function invalidItem(string $id): array
    {
        return [
            'id' => $id,
            'createdAt' => null,
            'formatVersion' => null,
            'tableCount' => null,
            'photoCount' => null,
            'sizeBytes' => null,
            'sha256' => null,
            'schemaMigration' => null,
            'validationStatus' => 'invalid',
        ];
    }

    private function writeAuditEvent(
        string $actorUserId,
        string $action,
        string $backupId,
        ?array $beforeData,
        ?array $afterData,
    ): void {
        $this->connection->beginTransaction();
        try {
            $statement = $this->connection->prepare(
                'INSERT INTO audit_log '
                . '(id, actor_user_id, module, action, result, entity_type, entity_id, before_data, after_data) '
                . 'VALUES (:id, :actor_user_id, :module, :action, :result, :entity_type, :entity_id, '
                . ':before_data, :after_data)',
            );
            $statement->execute([
                'id' => Uuid::v4(),
                'actor_user_id' => $actorUserId,
                'module' => 'backups',
                'action' => $action,
                'result' => 'success',
                'entity_type' => 'backup',
                'entity_id' => $backupId,
                'before_data' => $beforeData === null
                    ? null
                    : json_encode($beforeData, JSON_THROW_ON_ERROR),
                'after_data' => $afterData === null
                    ? null
                    : json_encode($afterData, JSON_THROW_ON_ERROR),
            ]);
            $this->connection->commit();
        } catch (Throwable $exception) {
            if ($this->connection->inTransaction()) {
                $this->connection->rollBack();
            }
            throw $exception;
        }
    }

    private function assertMigrationsCurrent(): void
    {
        $status = (new MigrationRunner($this->migrationDirectory))->status($this->connection);
        if (!$status['current']) {
            throw new ApiException(
                'No se puede crear el respaldo: primero hay que resolver el estado de las migraciones.',
                409,
            );
        }
    }

    private function assertNoUnsupportedDatabaseObjects(): void
    {
        foreach ([
            'views' => 'information_schema.views',
            'triggers' => 'information_schema.triggers',
            'routines' => 'information_schema.routines',
        ] as $label => $table) {
            $schemaColumn = match ($label) {
                'views' => 'table_schema',
                'triggers' => 'trigger_schema',
                default => 'routine_schema',
            };
            $statement = $this->connection->prepare(
                'SELECT COUNT(*) FROM ' . $table . ' WHERE ' . $schemaColumn . ' = DATABASE()',
            );
            $statement->execute();
            $count = (int) $statement->fetchColumn();
            $statement->closeCursor();
            if ($count !== 0) {
                throw new ApiException(
                    'La base contiene objetos adicionales que este respaldo no exporta.',
                    409,
                );
            }
        }
    }

    private function assertArchiveSupport(): void
    {
        if (!class_exists(PharData::class) || !extension_loaded('zlib')) {
            throw new ApiException(
                'Este servidor no tiene disponibles las funciones necesarias para crear respaldos comprimidos.',
                503,
            );
        }
    }

    private function ensureBackupDirectory(): void
    {
        $storageDirectory = $this->backendRoot . DIRECTORY_SEPARATOR . 'storage';
        if (is_link($storageDirectory) || is_link($this->backupDirectory)) {
            throw new RuntimeException('Backup storage must not use symbolic links.');
        }
        if (!is_dir($storageDirectory) && !@mkdir($storageDirectory, 0700, true)) {
            throw new RuntimeException('Unable to create private storage.');
        }
        if (!is_dir($this->backupDirectory) && !@mkdir($this->backupDirectory, 0700)) {
            throw new RuntimeException('Unable to create private backup storage.');
        }
        if (!@chmod($this->backupDirectory, 0700) || !is_writable($this->backupDirectory)) {
            throw new RuntimeException('Private backup storage is not writable.');
        }

        $backupRealPath = realpath($this->backupDirectory);
        $publicRealPath = realpath($this->publicDirectory);
        $documentRoot = $_SERVER['DOCUMENT_ROOT'] ?? '';
        if (!is_string($documentRoot) || trim($documentRoot) === '') {
            $documentRoot = $this->publicDirectory;
        }
        $documentRootRealPath = realpath($documentRoot);
        if (
            $backupRealPath === false
            || $publicRealPath === false
            || $documentRootRealPath === false
        ) {
            throw new RuntimeException('Unable to verify private backup storage.');
        }
        $backupPrefix = rtrim($backupRealPath, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
        $publicPrefixes = [
            rtrim($publicRealPath, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR,
            rtrim($documentRootRealPath, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR,
        ];
        foreach ($publicPrefixes as $publicPrefix) {
            if (str_starts_with(strtolower($backupPrefix), strtolower($publicPrefix))) {
                throw new RuntimeException('Backup storage must be outside the public directory.');
            }
        }
        $photoRealPath = realpath($this->photoDirectory);
        if (
            $photoRealPath !== false
            && (
                str_starts_with(strtolower($photoRealPath . DIRECTORY_SEPARATOR), strtolower($publicPrefixes[0]))
                || str_starts_with(strtolower($photoRealPath . DIRECTORY_SEPARATOR), strtolower($publicPrefixes[1]))
            )
        ) {
            throw new RuntimeException('Backup storage must be outside the public directory.');
        }

        if (!is_dir($this->migrationDirectory)) {
            throw new RuntimeException('Database migrations are unavailable.');
        }
    }

    /**
     * @return list<string>
     */
    private function directoryEntries(?string $directory = null): array
    {
        $entries = scandir($directory ?? $this->backupDirectory);
        if ($entries === false) {
            throw new RuntimeException('Unable to read private backup storage.');
        }

        return $entries;
    }

    private function archivePath(string $id): string
    {
        return $this->backupDirectory . DIRECTORY_SEPARATOR . 'backup-' . $id . '.tar.gz';
    }

    private function manifestPath(string $id): string
    {
        return $this->backupDirectory . DIRECTORY_SEPARATOR . 'backup-' . $id . '.json';
    }

    private function assertValidId(string $id): void
    {
        if (!$this->isUuid($id)) {
            throw new ApiException('El identificador del respaldo no es válido.', 422);
        }
    }

    private function isUuid(string $value): bool
    {
        return preg_match(
            '/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i',
            $value,
        ) === 1;
    }

    private function quoteIdentifier(string $identifier): string
    {
        return '`' . str_replace('`', '``', $identifier) . '`';
    }

    /**
     * @param resource $handle
     */
    private function writeAll($handle, string $value): void
    {
        while ($value !== '') {
            $written = fwrite($handle, $value);
            if ($written === false || $written === 0) {
                throw new RuntimeException('Unable to write the database backup.');
            }
            $value = substr($value, $written);
        }
    }

    private function assertWithinTimeLimit(float $startedAt): void
    {
        if (microtime(true) - $startedAt > self::MAX_BUILD_SECONDS) {
            throw new ApiException(
                'La creación del respaldo superó el tiempo permitido. Inténtalo cuando haya menos actividad.',
                503,
            );
        }
    }

    private function removeWorkDirectory(string $directory): void
    {
        if (!is_dir($directory) || is_link($directory)) {
            return;
        }

        foreach ($this->directoryEntries($directory) as $name) {
            if ($name === '.' || $name === '..') {
                continue;
            }
            $path = $directory . DIRECTORY_SEPARATOR . $name;
            if (is_file($path) && !is_link($path)) {
                @unlink($path);
            }
        }
        @rmdir($directory);
    }
}
