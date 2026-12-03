<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Infrastructure\Celebrations\CelebrationAdministration;
use App\Infrastructure\Database\ConnectionFactory;
use App\Security\AuthService;
use App\Security\CsrfProtection;
use App\Security\SessionManager;
use PDO;

final class CelebrationsController
{
    private readonly CsrfProtection $csrfProtection;

    public function __construct(private readonly SessionManager $sessions)
    {
        $this->csrfProtection = new CsrfProtection();
    }

    /**
     * @param array<string, string> $parameters
     */
    public function types(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('celebrations.read');
        JsonResponse::send(['types' => $this->administration($connection)->listTypes()]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function createType(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('celebrations.manage_types');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'type' => $this->administration($connection)->saveType($actor['id'], null, $payload),
        ], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateType(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('celebrations.manage_types');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'type' => $this->administration($connection)->saveType(
                $actor['id'],
                $parameters['id'] ?? '',
                $payload,
            ),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function roles(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('celebrations.read');
        JsonResponse::send(['roles' => $this->administration($connection)->listRoles()]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function createRole(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('celebrations.manage_roles');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'role' => $this->administration($connection)->saveRole($actor['id'], null, $payload),
        ], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateRole(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('celebrations.manage_roles');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'role' => $this->administration($connection)->saveRole(
                $actor['id'],
                $parameters['id'] ?? '',
                $payload,
            ),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function index(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('celebrations.read');
        JsonResponse::send($this->administration($connection)->listCelebrations([
            'search' => $this->queryString('search', ''),
            'status' => $this->queryString('status', 'all'),
            'typeId' => $this->queryNullableString('typeId'),
            'dateFrom' => $this->queryNullableString('dateFrom'),
            'dateTo' => $this->queryNullableString('dateTo'),
            'page' => $this->queryInteger('page', 1),
            'perPage' => $this->queryInteger('perPage', 25),
        ]));
    }

    /**
     * @param array<string, string> $parameters
     */
    public function create(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('celebrations.create');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'celebration' => $this->administration($connection)->createCelebration(
                $actor['id'],
                $payload,
            ),
        ], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function show(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $auth->requirePermission('celebrations.read');
        $auth->requirePermission('monaguillos.read');
        JsonResponse::send(
            $this->administration($connection)->showCelebration($parameters['id'] ?? ''),
        );
    }

    /**
     * @param array<string, string> $parameters
     */
    public function update(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('celebrations.update');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $this->administration($connection)->updateCelebration(
            $actor['id'],
            $parameters['id'] ?? '',
            $payload,
        );
        JsonResponse::send(['updated' => true]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateStatus(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        if ($auth->currentUser() === null) {
            throw new ApiException('Authentication required.', 401);
        }
        $payload = Request::jsonBody();
        $status = $payload['status'] ?? null;
        if ($status === 'cancelled') {
            $actor = $auth->requirePermission('celebrations.cancel');
        } else {
            $actor = $auth->requirePermission('celebrations.update');
        }
        $this->csrfProtection->assertValid($this->sessions);
        $this->administration($connection)->setStatus(
            $actor['id'],
            $parameters['id'] ?? '',
            $payload,
        );
        JsonResponse::send(['status' => $status]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateRequirements(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('celebrations.update');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $this->administration($connection)->setRequirements(
            $actor['id'],
            $parameters['id'] ?? '',
            $payload,
        );
        JsonResponse::send(['updated' => true]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function activeMonaguillos(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $auth->requirePermission('celebrations.manage_assignments');
        $auth->requirePermission('monaguillos.read');
        JsonResponse::send([
            'items' => $this->administration($connection)->listActiveMonaguillos(
                $this->queryString('search', ''),
            ),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function createAssignment(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $actor = $auth->requirePermission('celebrations.manage_assignments');
        $auth->requirePermission('monaguillos.read');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $allowConflicts = $payload['confirmConflict'] ?? false;
        if (!is_bool($allowConflicts)) {
            throw new ApiException('La confirmación de conflictos no es válida.', 422);
        }
        unset($payload['confirmConflict']);
        JsonResponse::send([
            'assignmentId' => $this->administration($connection)->createAssignment(
                $actor['id'],
                $parameters['id'] ?? '',
                $payload,
                $allowConflicts,
            ),
        ], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function removeAssignment(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('celebrations.manage_assignments');
        $this->csrfProtection->assertValid($this->sessions);
        $this->administration($connection)->removeAssignment(
            $actor['id'],
            $parameters['id'] ?? '',
            $parameters['assignmentId'] ?? '',
        );
        JsonResponse::send(['removed' => true]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function history(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $auth->requirePermission('celebrations.read_history');
        $auth->requirePermission('monaguillos.read');
        JsonResponse::send($this->administration($connection)->history(
            $parameters['monaguilloId'] ?? '',
            [
                'dateFrom' => $this->queryNullableString('dateFrom'),
                'dateTo' => $this->queryNullableString('dateTo'),
                'typeId' => $this->queryNullableString('typeId'),
                'page' => $this->queryInteger('page', 1),
                'perPage' => $this->queryInteger('perPage', 10),
            ],
        ));
    }

    private function administration(PDO $connection): CelebrationAdministration
    {
        return new CelebrationAdministration($connection);
    }

    private function queryString(string $name, string $default): string
    {
        $value = $_GET[$name] ?? $default;
        if (!is_string($value)) {
            throw new ApiException('Un parámetro de consulta no es válido.', 422);
        }

        return $value;
    }

    private function queryNullableString(string $name): ?string
    {
        $value = $_GET[$name] ?? null;
        if ($value === null || $value === '') {
            return null;
        }
        if (!is_string($value)) {
            throw new ApiException('Un parámetro de consulta no es válido.', 422);
        }

        return $value;
    }

    private function queryInteger(string $name, int $default): int
    {
        $value = $_GET[$name] ?? (string) $default;
        if (!is_string($value) || !ctype_digit($value)) {
            throw new ApiException('Un parámetro de paginación no es válido.', 422);
        }

        return (int) $value;
    }
}
