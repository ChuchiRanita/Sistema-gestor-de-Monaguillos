<?php

declare(strict_types=1);

use App\Config\Environment;
use App\Infrastructure\Database\ConnectionFactory;

require dirname(__DIR__) . '/src/bootstrap.php';

try {
    $database = Environment::required('DB_DATABASE');

    if (!preg_match('/^[A-Za-z0-9_]+$/', $database)) {
        throw new RuntimeException('Invalid database name.');
    }

    $connection = ConnectionFactory::createServerConnection();
    $connection->exec(
        'CREATE DATABASE IF NOT EXISTS `' . $database . '` '
        . 'CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci',
    );

    fwrite(STDOUT, "Database is ready.\n");
} catch (Throwable $exception) {
    error_log('Database creation failed (' . $exception::class . ').');
    fwrite(
        STDERR,
        "Database creation failed. Check backend/.env and the account's CREATE DATABASE permission.\n",
    );
    exit(1);
}
