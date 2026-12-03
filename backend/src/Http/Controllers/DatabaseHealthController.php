<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Config\Environment;
use App\Http\JsonResponse;
use App\Infrastructure\Database\ConnectionFactory;
use App\Infrastructure\Database\MigrationRunner;
use Throwable;

final class DatabaseHealthController
{
    public function __construct(private readonly MigrationRunner $migrationRunner)
    {
    }

    /**
     * @param array<string, string> $parameters
     */
    public function show(array $parameters = []): void
    {
        $expectedToken = Environment::get('DIAGNOSTICS_TOKEN');
        $providedToken = $_SERVER['HTTP_X_DIAGNOSTICS_TOKEN'] ?? '';

        if (
            $expectedToken === null
            || $expectedToken === ''
            || !is_string($providedToken)
            || !hash_equals($expectedToken, $providedToken)
        ) {
            JsonResponse::error('Not found', 404);
            return;
        }

        $databaseConnected = false;
        $migrationsCurrent = false;

        try {
            $connection = ConnectionFactory::create();
            $databaseConnected = true;
            $migrationsCurrent = $this->migrationRunner->status($connection)['current'];
        } catch (Throwable $exception) {
            error_log('Database health diagnostic failed.');
        }

        $healthy = $databaseConnected && $migrationsCurrent;

        JsonResponse::send([
            'status' => $healthy ? 'ok' : 'degraded',
            'backend' => true,
            'database' => $databaseConnected,
            'migrations_up_to_date' => $migrationsCurrent,
        ], $healthy ? 200 : 503);
    }
}
