<?php

declare(strict_types=1);

namespace App\Infrastructure;

use App\Http\ApiException;
use App\Support\Uuid;
use PDO;
use Throwable;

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
    public function save(string $actorId, mixed $organizationName): array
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
        $this->connection->beginTransaction();

        try {
            $currentStatement = $this->connection->query(
                'SELECT organization_name FROM coordination_settings WHERE id = 1 FOR UPDATE',
            );
            $currentRow = $currentStatement->fetch();
            $previousValue = $currentRow === false || $currentRow['organization_name'] === null
                ? null
                : (string) $currentRow['organization_name'];

            if ($previousValue !== $value) {
                $statement = $this->connection->prepare(
                    'INSERT INTO coordination_settings (id, organization_name) '
                    . 'VALUES (1, :organization_name) '
                    . 'ON DUPLICATE KEY UPDATE organization_name = VALUES(organization_name)',
                );
                $statement->execute(['organization_name' => $value]);
                $this->writeAudit($actorId, $previousValue !== null, $value !== null);
            }

            $this->connection->commit();
        } catch (Throwable $exception) {
            if ($this->connection->inTransaction()) {
                $this->connection->rollBack();
            }

            throw $exception;
        }

        return ['organizationName' => $value];
    }

    private function writeAudit(
        string $actorId,
        bool $wasConfigured,
        bool $isConfigured,
    ): void {
        $statement = $this->connection->prepare(
            'INSERT INTO audit_log '
            . '(id, actor_user_id, module, action, result, entity_type, entity_id, before_data, after_data) '
            . 'VALUES (:id, :actor_id, \'settings\', \'coordination_name_updated\', \'success\', '
            . '\'coordination_settings\', \'coordination\', :before_data, :after_data)',
        );
        $statement->execute([
            'id' => Uuid::v4(),
            'actor_id' => $actorId,
            'before_data' => json_encode(
                ['nameConfigured' => $wasConfigured],
                JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE,
            ),
            'after_data' => json_encode(
                ['nameConfigured' => $isConfigured],
                JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE,
            ),
        ]);
    }
}
