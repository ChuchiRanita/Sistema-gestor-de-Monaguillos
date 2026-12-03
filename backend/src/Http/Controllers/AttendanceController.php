<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Infrastructure\Attendance\AttendanceAdministration;
use App\Infrastructure\Database\ConnectionFactory;
use App\Security\AuthService;
use App\Security\CsrfProtection;
use App\Security\SessionManager;
use PDO;

final class AttendanceController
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
        (new AuthService($connection, $this->sessions))->requirePermission('attendance.read');

        JsonResponse::send(['types' => $this->administration($connection)->listTypes()]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function createType(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('attendance.create');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $this->assertKnownFields($payload, ['name']);
        $type = $this->administration($connection)->createType(
            $actor['id'],
            $payload['name'] ?? null,
        );

        JsonResponse::send(['type' => $type], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function index(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('attendance.read');
        $result = $this->administration($connection)->listSessions([
            'search' => $this->queryString('search', ''),
            'status' => $this->queryString('status', 'all'),
            'dateFrom' => $this->queryNullableString('dateFrom'),
            'dateTo' => $this->queryNullableString('dateTo'),
            'typeId' => $this->queryNullableString('typeId'),
            'page' => $this->queryInteger('page', 1),
            'perPage' => $this->queryInteger('perPage', 25),
        ]);

        JsonResponse::send($result);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function create(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $actor = $auth->requirePermission('attendance.create');
        $auth->requirePermission('monaguillos.read');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $id = $this->administration($connection)->createSession($actor['id'], $payload);

        JsonResponse::send(['sessionId' => $id], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function show(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $actor = $auth->requirePermission('attendance.read');
        $auth->requirePermission('monaguillos.read');
        $result = $this->administration($connection)->showSession(
            $parameters['id'] ?? '',
            in_array('attendance.read_observations', $actor['permissions'], true),
            in_array('monaguillos.read_photo', $actor['permissions'], true),
        );

        JsonResponse::send($result);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function update(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('attendance.update');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $this->administration($connection)->updateSession(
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
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('attendance.close');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $status = $payload['status'] ?? null;

        if (!is_string($status)) {
            throw new ApiException('El estado de sesión es obligatorio.', 422);
        }

        $this->administration($connection)->setSessionStatus(
            $actor['id'],
            $parameters['id'] ?? '',
            $status,
        );

        JsonResponse::send(['status' => $status]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function eligibleParticipants(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $auth->requirePermission('attendance.read');
        $auth->requirePermission('monaguillos.read');

        JsonResponse::send([
            'items' => $this->administration($connection)->listEligibleParticipants(
                $parameters['id'] ?? '',
            ),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function addParticipant(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $actor = $auth->requirePermission('attendance.update');
        $auth->requirePermission('monaguillos.read');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $this->assertKnownFields($payload, ['monaguilloId']);
        $monaguilloId = $payload['monaguilloId'] ?? null;

        if (!is_string($monaguilloId)) {
            throw new ApiException('Selecciona un monaguillo.', 422);
        }

        $this->administration($connection)->addParticipant(
            $actor['id'],
            $parameters['id'] ?? '',
            $monaguilloId,
        );

        JsonResponse::send(['participantAdded' => true], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function saveRecords(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('attendance.manage_status');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $records = $payload['records'] ?? null;

        if (!is_array($records) || !array_is_list($records)) {
            throw new ApiException('La lista de asistencias no es válida.', 422);
        }
        foreach ($records as $record) {
            if (
                is_array($record)
                && array_key_exists('observation', $record)
                && !in_array('attendance.read_observations', $actor['permissions'], true)
            ) {
                throw new ApiException(
                    'No tienes permiso para consultar o modificar observaciones de asistencia.',
                    403,
                );
            }
        }
        if (array_diff(array_keys($payload), ['records']) !== []) {
            throw new ApiException('La solicitud contiene campos no permitidos.', 422);
        }

        $this->administration($connection)->saveRecords(
            $actor['id'],
            $parameters['id'] ?? '',
            $records,
        );

        JsonResponse::send(['saved' => count($records)]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function statistics(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('attendance.read');

        JsonResponse::send([
            'statistics' => $this->administration($connection)->statistics([
                'dateFrom' => $this->queryNullableString('dateFrom'),
                'dateTo' => $this->queryNullableString('dateTo'),
            ]),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function history(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $actor = $auth->requirePermission('attendance.read');
        $auth->requirePermission('monaguillos.read');

        JsonResponse::send($this->administration($connection)->history(
            $parameters['monaguilloId'] ?? '',
            [
                'dateFrom' => $this->queryNullableString('dateFrom'),
                'dateTo' => $this->queryNullableString('dateTo'),
                'page' => $this->queryInteger('page', 1),
                'perPage' => $this->queryInteger('perPage', 25),
            ],
            in_array('attendance.read_observations', $actor['permissions'], true),
        ));
    }

    private function administration(PDO $connection): AttendanceAdministration
    {
        return new AttendanceAdministration($connection);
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

    /**
     * @param array<string, mixed> $payload
     * @param list<string> $allowed
     */
    private function assertKnownFields(array $payload, array $allowed): void
    {
        if (array_diff(array_keys($payload), $allowed) !== []) {
            throw new ApiException('La solicitud contiene campos no permitidos.', 422);
        }
    }
}
