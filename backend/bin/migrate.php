<?php

declare(strict_types=1);

use App\Infrastructure\Database\ConnectionFactory;
use App\Infrastructure\Database\MigrationRunner;

require dirname(__DIR__) . '/src/bootstrap.php';

$operation = $argv[1] ?? 'status';
$runner = new MigrationRunner(dirname(__DIR__, 2) . '/database/migrations');

if (!in_array($operation, ['status', 'migrate'], true)) {
    fwrite(STDERR, "Usage: php backend/bin/migrate.php [status|migrate]\n");
    exit(2);
}

try {
    $connection = ConnectionFactory::create();

    if ($operation === 'status') {
        $status = $runner->status($connection);
        $message = $status['current']
            ? 'Migrations are up to date.'
            : sprintf('Migrations pending: %d.', $status['pending']);
        fwrite(STDOUT, $message . "\n");
        exit($status['current'] ? 0 : 1);
    }

    $executed = $runner->migrate($connection);
    fwrite(
        STDOUT,
        $executed === []
            ? "No pending migrations.\n"
            : "Applied migrations:\n - " . implode("\n - ", $executed) . "\n",
    );
} catch (Throwable $exception) {
    error_log('Database migration command failed (' . $exception::class . ').');
    fwrite(STDERR, "Database migration failed. Check the connection and migration files.\n");
    exit(1);
}
