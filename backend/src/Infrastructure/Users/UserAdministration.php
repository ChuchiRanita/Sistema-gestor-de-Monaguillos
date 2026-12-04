<?php

declare(strict_types=1);

namespace App\Infrastructure\Users;

use App\Http\ApiException;
use App\Support\Uuid;
use PDO;
use PDOException;
use Throwable;

final class UserAdministration
{
    private const MAX_ACTIVE_USERS = 5;

    public function __construct(private readonly PDO $connection)
    {
    }

    public function hasAdministrator(): bool
    {
        $statement = $this->connection->query(
            "SELECT COUNT(*) FROM users JOIN roles ON roles.id = users.role_id "
            . "WHERE roles.code = 'administrator'",
        );

        return (int) $statement->fetchColumn() > 0;
    }

    /**
     * @return array{users: list<array<string, mixed>>, roles: list<array<string, string>>}
     */
    public function listUsers(): array
    {
        $users = $this->connection->query(
            'SELECT users.id, users.username, users.role_id, roles.code AS role_code, '
            . 'roles.name AS role_name, users.is_active, users.created_at, users.last_login_at '
            . 'FROM users JOIN roles ON roles.id = users.role_id '
            . 'ORDER BY users.username',
        )->fetchAll();
        $roles = $this->connection->query(
            'SELECT id, code, name FROM roles WHERE is_active = 1 ORDER BY name',
        )->fetchAll();

        return [
            'users' => array_map(static function (array $user): array {
                return [
                    'id' => (string) $user['id'],
                    'username' => (string) $user['username'],
                    'role' => [
                        'id' => (string) $user['role_id'],
                        'code' => (string) $user['role_code'],
                        'name' => (string) $user['role_name'],
                    ],
                    'isActive' => (bool) $user['is_active'],
                    'createdAt' => (string) $user['created_at'],
                    'lastLoginAt' => $user['last_login_at'] === null
                        ? null
                        : (string) $user['last_login_at'],
                ];
            }, $users),
            'roles' => array_map(static fn (array $role): array => [
                'id' => (string) $role['id'],
                'code' => (string) $role['code'],
                'name' => (string) $role['name'],
            ], $roles),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function createUser(
        string $actorId,
        string $username,
        string $password,
        string $roleId,
    ): array {
        $username = $this->validatedUsername($username);
        $passwordHash = $this->validatedPasswordHash($password);
        $this->assertUuid($roleId);

        try {
            $userId = $this->transaction(function () use (
                $actorId,
                $username,
                $passwordHash,
                $roleId,
            ): string {
                $this->lockAdministratorRole();
                $this->assertActiveRoleExists($roleId);
                $this->assertActiveUserCapacity();

                $userId = Uuid::v4();
                $statement = $this->connection->prepare(
                    'INSERT INTO users (id, username, password_hash, role_id, is_active) '
                    . 'VALUES (:id, :username, :password_hash, :role_id, 1)',
                );
                $statement->execute([
                    'id' => $userId,
                    'username' => $username,
                    'password_hash' => $passwordHash,
                    'role_id' => $roleId,
                ]);
                $this->writeAudit($actorId, $userId, 'user.created', null, [
                    'role_id' => $roleId,
                    'is_active' => true,
                ]);

                return $userId;
            });
        } catch (PDOException $exception) {
            $this->throwIfDuplicateUsername($exception);
            throw $exception;
        }

        return $this->findUser($userId);
    }

    /**
     * Creates the first administrator and refuses to replace an existing one.
     *
     * @return array<string, mixed>
     */
    public function createFirstAdministrator(string $username, string $password): array
    {
        $username = $this->validatedUsername($username);
        $passwordHash = $this->validatedPasswordHash($password);

        try {
            $userId = $this->transaction(function () use ($username, $passwordHash): string {
                $administratorRoleId = $this->lockAdministratorRole();
                $existingAdministrator = $this->connection->prepare(
                    'SELECT COUNT(*) FROM users WHERE role_id = :role_id',
                );
                $existingAdministrator->execute(['role_id' => $administratorRoleId]);

                if ((int) $existingAdministrator->fetchColumn() > 0) {
                    throw new ApiException('An administrator account already exists.', 409);
                }

                $this->assertActiveUserCapacity();
                $userId = Uuid::v4();
                $statement = $this->connection->prepare(
                    'INSERT INTO users (id, username, password_hash, role_id, is_active) '
                    . 'VALUES (:id, :username, :password_hash, :role_id, 1)',
                );
                $statement->execute([
                    'id' => $userId,
                    'username' => $username,
                    'password_hash' => $passwordHash,
                    'role_id' => $administratorRoleId,
                ]);
                $this->writeAudit($userId, $userId, 'user.initial_administrator_created', null, [
                    'role_id' => $administratorRoleId,
                    'is_active' => true,
                ]);

                return $userId;
            });
        } catch (PDOException $exception) {
            $this->throwIfDuplicateUsername($exception);
            throw $exception;
        }

        return $this->findUser($userId);
    }

    /**
     * @param array<string, mixed> $changes
     * @return array<string, mixed>
     */
    public function updateUser(string $actorId, string $userId, array $changes): array
    {
        $this->assertUuid($userId);
        $allowedKeys = ['roleId', 'isActive'];

        if ($changes === [] || array_diff(array_keys($changes), $allowedKeys) !== []) {
            throw new ApiException('Provide a valid role or account status change.', 422);
        }

        if (array_key_exists('roleId', $changes)) {
            if (!is_string($changes['roleId'])) {
                throw new ApiException('The role is invalid.', 422);
            }

            $this->assertUuid($changes['roleId']);
        }

        if (array_key_exists('isActive', $changes) && !is_bool($changes['isActive'])) {
            throw new ApiException('The account status is invalid.', 422);
        }

        $this->transaction(function () use ($actorId, $userId, $changes): void {
            $this->lockAdministratorRole();
            $currentStatement = $this->connection->prepare(
                'SELECT users.role_id, users.is_active, roles.code AS role_code '
                . 'FROM users JOIN roles ON roles.id = users.role_id '
                . 'WHERE users.id = :id FOR UPDATE',
            );
            $currentStatement->execute(['id' => $userId]);
            $current = $currentStatement->fetch();

            if ($current === false) {
                throw new ApiException('User not found.', 404);
            }

            $nextRoleId = array_key_exists('roleId', $changes)
                ? (string) $changes['roleId']
                : (string) $current['role_id'];
            $nextIsActive = array_key_exists('isActive', $changes)
                ? $changes['isActive']
                : (bool) $current['is_active'];

            if ($userId === $actorId && !$nextIsActive) {
                throw new ApiException('You cannot deactivate your own account.', 409);
            }

            if ($userId === $actorId && $nextRoleId !== (string) $current['role_id']) {
                $this->assertRoleCode($nextRoleId, 'administrator');
            }

            if ($nextRoleId !== (string) $current['role_id']) {
                $this->assertActiveRoleExists($nextRoleId);
            }

            if ((int) $current['is_active'] === 0 && $nextIsActive) {
                $this->assertActiveUserCapacity();
            }

            if (
                $nextRoleId === (string) $current['role_id']
                && (int) $nextIsActive === (int) $current['is_active']
            ) {
                return;
            }

            $update = $this->connection->prepare(
                'UPDATE users SET role_id = :role_id, is_active = :is_active, '
                . 'auth_version = auth_version + 1 WHERE id = :id',
            );
            $update->execute([
                'role_id' => $nextRoleId,
                'is_active' => $nextIsActive ? 1 : 0,
                'id' => $userId,
            ]);

            $this->writeAudit($actorId, $userId, 'user.updated', [
                'role_id' => (string) $current['role_id'],
                'is_active' => (bool) $current['is_active'],
            ], [
                'role_id' => $nextRoleId,
                'is_active' => $nextIsActive,
            ]);
        });

        return $this->findUser($userId);
    }

    public function resetPassword(string $actorId, string $userId, string $password): void
    {
        $this->assertUuid($userId);
        $passwordHash = $this->validatedPasswordHash($password);

        $this->transaction(function () use ($actorId, $userId, $passwordHash): void {
            $this->lockAdministratorRole();
            $exists = $this->connection->prepare(
                'SELECT id FROM users WHERE id = :id FOR UPDATE',
            );
            $exists->execute(['id' => $userId]);

            if ($exists->fetchColumn() === false) {
                throw new ApiException('User not found.', 404);
            }

            $update = $this->connection->prepare(
                'UPDATE users SET password_hash = :password_hash, '
                . 'auth_version = auth_version + 1 WHERE id = :id',
            );
            $update->execute([
                'password_hash' => $passwordHash,
                'id' => $userId,
            ]);
            $this->writeAudit($actorId, $userId, 'user.password_reset', null, null);
        });
    }

    /**
     * @return array<string, mixed>
     */
    private function findUser(string $userId): array
    {
        $statement = $this->connection->prepare(
            'SELECT users.id, users.username, users.role_id, roles.code AS role_code, '
            . 'roles.name AS role_name, users.is_active, users.created_at, users.last_login_at '
            . 'FROM users JOIN roles ON roles.id = users.role_id WHERE users.id = :id',
        );
        $statement->execute(['id' => $userId]);
        $user = $statement->fetch();

        if ($user === false) {
            throw new ApiException('User not found.', 404);
        }

        return [
            'id' => (string) $user['id'],
            'username' => (string) $user['username'],
            'role' => [
                'id' => (string) $user['role_id'],
                'code' => (string) $user['role_code'],
                'name' => (string) $user['role_name'],
            ],
            'isActive' => (bool) $user['is_active'],
            'createdAt' => (string) $user['created_at'],
            'lastLoginAt' => $user['last_login_at'] === null
                ? null
                : (string) $user['last_login_at'],
        ];
    }

    private function lockAdministratorRole(): string
    {
        $statement = $this->connection->query(
            "SELECT id FROM roles WHERE code = 'administrator' AND is_active = 1 FOR UPDATE",
        );
        $roleId = $statement->fetchColumn();

        if ($roleId === false) {
            throw new ApiException('The administrator role is not configured.', 500);
        }

        return (string) $roleId;
    }

    private function assertActiveUserCapacity(): void
    {
        $activeCount = (int) $this->connection->query(
            'SELECT COUNT(*) FROM users WHERE is_active = 1',
        )->fetchColumn();

        if ($activeCount >= self::MAX_ACTIVE_USERS) {
            throw new ApiException('The maximum number of active users has been reached.', 409);
        }
    }

    private function assertActiveRoleExists(string $roleId): void
    {
        $statement = $this->connection->prepare(
            'SELECT id FROM roles WHERE id = :id AND is_active = 1',
        );
        $statement->execute(['id' => $roleId]);

        if ($statement->fetchColumn() === false) {
            throw new ApiException('The selected role is unavailable.', 422);
        }
    }

    private function assertRoleCode(string $roleId, string $expectedCode): void
    {
        $statement = $this->connection->prepare(
            'SELECT code FROM roles WHERE id = :id AND is_active = 1',
        );
        $statement->execute(['id' => $roleId]);

        if ($statement->fetchColumn() !== $expectedCode) {
            throw new ApiException('You cannot remove your administrator role.', 409);
        }
    }

    private function writeAudit(
        string $actorId,
        string $userId,
        string $action,
        ?array $before,
        ?array $after,
    ): void {
        $statement = $this->connection->prepare(
            'INSERT INTO audit_log '
            . '(id, actor_user_id, module, action, result, entity_type, entity_id, before_data, after_data) '
            . 'VALUES (:id, :actor_id, :module, :action, \'success\', :entity_type, :entity_id, :before_data, :after_data)',
        );
        $statement->execute([
            'id' => Uuid::v4(),
            'actor_id' => $actorId,
            'module' => 'users',
            'action' => $action,
            'entity_type' => 'user',
            'entity_id' => $userId,
            'before_data' => $before === null
                ? null
                : json_encode($before, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES),
            'after_data' => $after === null
                ? null
                : json_encode($after, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES),
        ]);
    }

    private function validatedUsername(string $username): string
    {
        $username = trim($username);

        if (!preg_match('/^[A-Za-z0-9._-]{3,120}$/', $username)) {
            throw new ApiException(
                'Username must be 3 to 120 characters using letters, numbers, dot, underscore or hyphen.',
                422,
            );
        }

        return $username;
    }

    private function validatedPasswordHash(string $password): string
    {
        if (
            strlen($password) < 12
            || strlen($password) > 72
            || str_contains($password, "\0")
        ) {
            throw new ApiException('Password must contain 12 to 72 bytes.', 422);
        }

        return password_hash($password, PASSWORD_DEFAULT);
    }

    private function assertUuid(string $value): void
    {
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $value)) {
            throw new ApiException('The identifier is invalid.', 422);
        }
    }

    private function throwIfDuplicateUsername(PDOException $exception): void
    {
        if (
            (string) $exception->getCode() === '23000'
            && (int) ($exception->errorInfo[1] ?? 0) === 1062
        ) {
            throw new ApiException('Username already exists.', 409);
        }
    }

    private function transaction(callable $operation): mixed
    {
        $this->connection->beginTransaction();

        try {
            $result = $operation();
            $this->connection->commit();

            return $result;
        } catch (Throwable $exception) {
            if ($this->connection->inTransaction()) {
                $this->connection->rollBack();
            }

            throw $exception;
        }
    }
}
