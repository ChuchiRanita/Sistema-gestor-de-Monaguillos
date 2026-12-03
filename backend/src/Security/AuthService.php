<?php

declare(strict_types=1);

namespace App\Security;

use App\Http\ApiException;
use PDO;

final class AuthService
{
    private const IDLE_TIMEOUT_SECONDS = 1800;

    public function __construct(
        private readonly PDO $connection,
        private readonly SessionManager $sessions,
    ) {
    }

    /**
     * @return array{id: string, username: string, role: array{id: string, code: string, name: string}, permissions: list<string>}|null
     */
    public function currentUser(): ?array
    {
        $this->sessions->start();
        $userId = $_SESSION['user_id'] ?? null;

        if (!is_string($userId)) {
            return null;
        }

        $lastActivity = $_SESSION['last_activity'] ?? null;

        if (
            !is_int($lastActivity)
            || time() - $lastActivity > self::IDLE_TIMEOUT_SECONDS
        ) {
            $this->sessions->clearAuthentication();
            return null;
        }

        $statement = $this->connection->prepare(
            'SELECT users.id, users.username, users.is_active, users.auth_version, '
            . 'roles.id AS role_id, roles.code AS role_code, roles.name AS role_name '
            . 'FROM users JOIN roles ON roles.id = users.role_id '
            . 'WHERE users.id = :id LIMIT 1',
        );
        $statement->execute(['id' => $userId]);
        $row = $statement->fetch();

        if (
            $row === false
            || (int) $row['is_active'] !== 1
            || !isset($_SESSION['auth_version'])
            || (int) $_SESSION['auth_version'] !== (int) $row['auth_version']
        ) {
            $this->sessions->clearAuthentication();
            return null;
        }

        $_SESSION['last_activity'] = time();
        $permissionsStatement = $this->connection->prepare(
            'SELECT permissions.code FROM role_permissions '
            . 'JOIN permissions ON permissions.id = role_permissions.permission_id '
            . 'WHERE role_permissions.role_id = :role_id ORDER BY permissions.code',
        );
        $permissionsStatement->execute(['role_id' => $row['role_id']]);

        return [
            'id' => (string) $row['id'],
            'username' => (string) $row['username'],
            'role' => [
                'id' => (string) $row['role_id'],
                'code' => (string) $row['role_code'],
                'name' => (string) $row['role_name'],
            ],
            'permissions' => array_map(
                'strval',
                $permissionsStatement->fetchAll(PDO::FETCH_COLUMN),
            ),
        ];
    }

    /**
     * @return array{id: string, username: string, role: array{id: string, code: string, name: string}, permissions: list<string>}
     */
    public function login(string $username, string $password): array
    {
        $username = trim($username);
        $loginKey = $this->loginKey($username);
        $this->removeExpiredLoginAttempts();

        if ($this->isLoginLocked($loginKey)) {
            password_hash($password, PASSWORD_DEFAULT);
            throw new ApiException('Invalid username or password.', 401);
        }

        $statement = $this->connection->prepare(
            'SELECT id, username, password_hash, role_id, is_active, auth_version '
            . 'FROM users WHERE username = :username LIMIT 1',
        );
        $statement->execute(['username' => $username]);
        $row = $statement->fetch();

        if ($row === false) {
            $this->recordFailedLogin($loginKey);
            password_hash($password, PASSWORD_DEFAULT);
            throw new ApiException('Invalid username or password.', 401);
        }

        $passwordMatches = password_verify($password, (string) $row['password_hash']);

        if (!$passwordMatches || (int) $row['is_active'] !== 1) {
            $this->recordFailedLogin($loginKey);
            throw new ApiException('Invalid username or password.', 401);
        }

        $this->clearFailedLogins($loginKey);
        $authVersion = (int) $row['auth_version'];

        if (password_needs_rehash((string) $row['password_hash'], PASSWORD_DEFAULT)) {
            $newPasswordHash = password_hash($password, PASSWORD_DEFAULT);
            $update = $this->connection->prepare(
                'UPDATE users SET password_hash = :password_hash, '
                . 'auth_version = auth_version + 1, last_login_at = UTC_TIMESTAMP() '
                . 'WHERE id = :id',
            );
            $update->execute([
                'password_hash' => $newPasswordHash,
                'id' => $row['id'],
            ]);
            $authVersion++;
        } else {
            $update = $this->connection->prepare(
                'UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = :id',
            );
            $update->execute(['id' => $row['id']]);
        }

        $this->sessions->regenerateId();
        $_SESSION['user_id'] = (string) $row['id'];
        $_SESSION['auth_version'] = $authVersion;
        $_SESSION['last_activity'] = time();
        $this->sessions->rotateCsrfToken();

        $user = $this->currentUser();

        if ($user === null) {
            throw new ApiException('Authentication required.', 401);
        }

        return $user;
    }

    private function loginKey(string $username): string
    {
        $remoteAddress = $_SERVER['REMOTE_ADDR'] ?? 'unknown';

        return hash('sha256', strtolower($username) . "\0" . (string) $remoteAddress);
    }

    private function isLoginLocked(string $loginKey): bool
    {
        $statement = $this->connection->prepare(
            'SELECT 1 FROM auth_login_attempts '
            . 'WHERE login_key = :login_key AND locked_until > UTC_TIMESTAMP()',
        );
        $statement->execute(['login_key' => $loginKey]);

        return $statement->fetchColumn() !== false;
    }

    private function recordFailedLogin(string $loginKey): void
    {
        $statement = $this->connection->prepare(
            'INSERT INTO auth_login_attempts '
            . '(login_key, failed_attempts, last_failed_at, locked_until) '
            . 'VALUES (:login_key, 1, UTC_TIMESTAMP(), NULL) '
            . 'ON DUPLICATE KEY UPDATE '
            . 'failed_attempts = CASE '
            . 'WHEN last_failed_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) '
            . 'OR (locked_until IS NOT NULL AND locked_until <= UTC_TIMESTAMP()) '
            . 'THEN 1 ELSE LEAST(failed_attempts + 1, 65535) END, '
            . 'locked_until = CASE '
            . 'WHEN last_failed_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) '
            . 'OR (locked_until IS NOT NULL AND locked_until <= UTC_TIMESTAMP()) '
            . 'THEN NULL '
            . 'WHEN failed_attempts >= 5 '
            . 'THEN DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) '
            . 'ELSE locked_until END, '
            . 'last_failed_at = UTC_TIMESTAMP()',
        );
        $statement->execute(['login_key' => $loginKey]);
    }

    private function clearFailedLogins(string $loginKey): void
    {
        $statement = $this->connection->prepare(
            'DELETE FROM auth_login_attempts WHERE login_key = :login_key',
        );
        $statement->execute(['login_key' => $loginKey]);
    }

    private function removeExpiredLoginAttempts(): void
    {
        $this->connection->exec(
            'DELETE FROM auth_login_attempts '
            . 'WHERE last_failed_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY) LIMIT 100',
        );
    }

    /**
     * @return array{id: string, username: string, role: array{id: string, code: string, name: string}, permissions: list<string>}
     */
    public function requireAuthenticated(): array
    {
        $user = $this->currentUser();

        if ($user === null) {
            throw new ApiException('Authentication required.', 401);
        }

        return $user;
    }

    /**
     * @return array{id: string, username: string, role: array{id: string, code: string, name: string}, permissions: list<string>}
     */
    public function requirePermission(string $permission): array
    {
        $user = $this->requireAuthenticated();

        if (!in_array($permission, $user['permissions'], true)) {
            throw new ApiException('Forbidden.', 403);
        }

        return $user;
    }
}
