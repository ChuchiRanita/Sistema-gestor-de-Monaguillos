<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Infrastructure\Database\ConnectionFactory;
use App\Infrastructure\MassSchedules\MassScheduleAdministration;
use App\Security\AuthService;
use App\Security\CsrfProtection;
use App\Security\SessionManager;
use PDO;

final class MassSchedulesController
{
    private readonly CsrfProtection $csrfProtection;

    public function __construct(private readonly SessionManager $sessions)
    {
        $this->csrfProtection = new CsrfProtection();
    }

    /**
     * @param array<string, string> $parameters
     */
    public function services(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('mass_schedules.read');
        JsonResponse::send($this->administration($connection)->listServices());
    }

    /**
     * @param array<string, string> $parameters
     */
    public function createService(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('mass_schedules.manage');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'service' => $this->administration($connection)->saveService(
                $actor['id'],
                null,
                $payload,
            ),
        ], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateService(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('mass_schedules.manage');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'service' => $this->administration($connection)->saveService(
                $actor['id'],
                $parameters['id'] ?? '',
                $payload,
            ),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function current(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $auth->requirePermission('mass_schedules.read');
        $auth->requirePermission('monaguillos.read');
        $weekdayValue = $this->queryNullableString('weekday');
        $weekday = null;
        if ($weekdayValue !== null) {
            if (!ctype_digit($weekdayValue)) {
                throw new ApiException('El día de la semana no es válido.', 422);
            }
            $weekday = (int) $weekdayValue;
        }

        JsonResponse::send($this->administration($connection)->currentSchedule([
            'weekday' => $weekday,
            'serviceId' => $this->queryNullableString('serviceId'),
            'time' => $this->queryNullableString('time'),
            'memberStatus' => $this->queryString('memberStatus', 'active'),
            'search' => $this->queryString('search', ''),
        ]));
    }

    /**
     * @param array<string, string> $parameters
     */
    public function periods(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('mass_schedules.read');
        JsonResponse::send($this->administration($connection)->listPeriods());
    }

    /**
     * @param array<string, string> $parameters
     */
    public function createPeriod(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $actor = $auth->requirePermission('mass_schedules.manage');
        $auth->requirePermission('monaguillos.read');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send(
            $this->administration($connection)->createPeriod($actor['id'], $payload),
            201,
        );
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updatePeriod(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $actor = $auth->requirePermission('mass_schedules.manage');
        $auth->requirePermission('monaguillos.read');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send(
            $this->administration($connection)->updatePeriod(
                $actor['id'],
                $parameters['id'] ?? '',
                $payload,
            ),
        );
    }

    /**
     * @param array<string, string> $parameters
     */
    public function deletePeriod(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('mass_schedules.manage');
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send(
            $this->administration($connection)->deletePeriod(
                $actor['id'],
                $parameters['id'] ?? '',
            ),
        );
    }

    /**
     * @param array<string, string> $parameters
     */
    public function showPeriod(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $auth->requirePermission('mass_schedules.read');
        $auth->requirePermission('monaguillos.read');
        JsonResponse::send(
            $this->administration($connection)->showPeriod($parameters['id'] ?? ''),
        );
    }

    /**
     * @param array<string, string> $parameters
     */
    public function activeMonaguillos(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $auth->requirePermission('mass_schedules.read');
        $auth->requirePermission('monaguillos.read');
        JsonResponse::send($this->administration($connection)->activeMonaguillos());
    }

    /**
     * @param array<string, string> $parameters
     */
    public function history(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $auth->requirePermission('mass_schedules.read');
        $auth->requirePermission('monaguillos.read');
        JsonResponse::send(
            $this->administration($connection)->history($parameters['monaguilloId'] ?? ''),
        );
    }

    private function administration(PDO $connection): MassScheduleAdministration
    {
        return new MassScheduleAdministration($connection);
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
}
