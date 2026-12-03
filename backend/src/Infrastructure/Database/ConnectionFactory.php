<?php

declare(strict_types=1);

namespace App\Infrastructure\Database;

use App\Config\Environment;
use PDO;
use RuntimeException;

final class ConnectionFactory
{
    public static function create(): PDO
    {
        $database = Environment::required('DB_DATABASE');

        if (!preg_match('/^[A-Za-z0-9_]+$/', $database)) {
            throw new RuntimeException('The configured database name is invalid.');
        }

        return self::connect($database);
    }

    public static function createServerConnection(): PDO
    {
        return self::connect(null, 'DB_CREATE_USERNAME', 'DB_CREATE_PASSWORD');
    }

    private static function connect(
        ?string $database,
        string $usernameSetting = 'DB_USERNAME',
        string $passwordSetting = 'DB_PASSWORD',
    ): PDO {
        $host = Environment::required('DB_HOST');
        $portValue = Environment::get('DB_PORT', '3306');
        $username = Environment::required($usernameSetting);
        $password = Environment::get($passwordSetting, '') ?? '';

        if (!preg_match('/^[A-Za-z0-9._:-]+$/', $host)) {
            throw new RuntimeException('The configured database host is invalid.');
        }

        if (
            $portValue === null
            || !ctype_digit($portValue)
            || (int) $portValue < 1
            || (int) $portValue > 65535
        ) {
            throw new RuntimeException('The configured database port is invalid.');
        }

        $dsn = sprintf('mysql:host=%s;port=%d;charset=utf8mb4', $host, (int) $portValue);

        if ($database !== null) {
            $dsn .= ';dbname=' . $database;
        }

        $connection = new PDO($dsn, $username, $password, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
        $connection->exec("SET time_zone = '+00:00'");

        return $connection;
    }
}
