<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Config\StoragePath;
use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Infrastructure\BackupAdministration;
use App\Infrastructure\Database\ConnectionFactory;
use App\Security\AuthService;
use App\Security\CsrfProtection;
use App\Security\SessionManager;
use PDO;

final class BackupController
{
    private readonly CsrfProtection $csrfProtection;

    public function __construct(private readonly SessionManager $sessions)
    {
        $this->csrfProtection = new CsrfProtection();
    }

    /**
     * @param array<string, string> $parameters
     */
    public function index(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('backups.manage');

        JsonResponse::send([
            'backups' => $this->administration($connection)->list(),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function create(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('backups.manage');
        $this->csrfProtection->assertValid($this->sessions);
        $backup = $this->administration($connection)->create($actor['id']);

        JsonResponse::send(['backup' => $backup], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function download(array $parameters): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('backups.manage');
        $backup = $this->administration($connection)
            ->prepareDownload($parameters['id'] ?? '', $actor['id']);
        $stream = fopen($backup['path'], 'rb');

        if ($stream === false) {
            throw new ApiException('No se pudo abrir el respaldo para descargarlo.', 503);
        }

        if (session_status() === PHP_SESSION_ACTIVE) {
            session_write_close();
        }
        header('Content-Type: application/gzip');
        header('Content-Length: ' . $backup['sizeBytes']);
        header('Content-Disposition: attachment; filename="' . $backup['fileName'] . '"');
        header('Cache-Control: no-store, private');
        header('X-Content-Type-Options: nosniff');
        fpassthru($stream);
        fclose($stream);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function delete(array $parameters): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('backups.manage');
        $this->csrfProtection->assertValid($this->sessions);
        $this->administration($connection)->delete($parameters['id'] ?? '', $actor['id']);

        JsonResponse::send(['status' => 'ok']);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function recordManualRestore(array $parameters): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('backups.manage');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        if ($payload !== ['confirmed' => true]) {
            throw new ApiException('Confirma que terminaste la restauración manual.', 422);
        }
        $this->administration($connection)
            ->recordManualRestore($parameters['id'] ?? '', $actor['id']);

        JsonResponse::send(['status' => 'ok'], 201);
    }

    private function administration(PDO $connection): BackupAdministration
    {
        return new BackupAdministration(
            $connection,
            dirname(__DIR__, 3),
            StoragePath::root(),
        );
    }
}
