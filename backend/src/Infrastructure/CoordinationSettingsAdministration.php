<?php

declare(strict_types=1);

namespace App\Infrastructure;

use App\Http\ApiException;
use PDO;

final class CoordinationSettingsAdministration
{
    public function __construct(private readonly PDO $connection)
    {
    }

    /**
     * @return array{organizationName: ?string}
     */
    public function current(): array
    {
        $statement = $this->connection->query(
            'SELECT organization_name FROM coordination_settings WHERE id = 1',
        );
        $row = $statement->fetch();

        return [
            'organizationName' => $row === false || $row['organization_name'] === null
                ? null
                : (string) $row['organization_name'],
        ];
    }

    /**
     * @return array{organizationName: ?string}
     */
    public function save(mixed $organizationName): array
    {
        if (!is_string($organizationName)) {
            throw new ApiException('El nombre de la coordinación no es válido.', 422);
        }

        $name = trim($organizationName);

        $length = preg_match_all('/./us', $name);
        if (
            $length === false
            || $length > 120
            || preg_match('/[\x00-\x1F\x7F]/u', $name) === 1
        ) {
            throw new ApiException('El nombre no puede superar 120 caracteres.', 422);
        }

        $value = $name === '' ? null : $name;
        $statement = $this->connection->prepare(
            'INSERT INTO coordination_settings (id, organization_name) '
            . 'VALUES (1, :organization_name) '
            . 'ON DUPLICATE KEY UPDATE organization_name = VALUES(organization_name)',
        );
        $statement->execute(['organization_name' => $value]);

        return $this->current();
    }
}
