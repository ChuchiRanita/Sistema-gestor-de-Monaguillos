<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Infrastructure\Database\ConnectionFactory;
use App\Infrastructure\Evaluations\EvaluationAdministration;
use App\Security\AuthService;
use App\Security\CsrfProtection;
use App\Security\SessionManager;
use PDO;

final class EvaluationsController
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
        (new AuthService($connection, $this->sessions))->requirePermission('evaluations.read');
        JsonResponse::send(['types' => $this->administration($connection)->listTypes()]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function createType(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('evaluations.manage_templates');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'type' => $this->administration($connection)->createType($actor['id'], $payload),
        ], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateType(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('evaluations.manage_templates');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'type' => $this->administration($connection)->updateType(
                $actor['id'],
                $parameters['id'] ?? '',
                $payload,
            ),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function templates(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('evaluations.read');
        JsonResponse::send(['templates' => $this->administration($connection)->listTemplates()]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function createTemplate(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('evaluations.manage_templates');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'template' => $this->administration($connection)->saveTemplate(
                $actor['id'],
                null,
                $payload,
            ),
        ], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateTemplate(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('evaluations.manage_templates');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'template' => $this->administration($connection)->saveTemplate(
                $actor['id'],
                $parameters['id'] ?? '',
                $payload,
            ),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function applications(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('evaluations.read');
        JsonResponse::send($this->administration($connection)->listApplications([
            'search' => $this->queryString('search', ''),
            'status' => $this->queryString('status', 'all'),
            'dateFrom' => $this->queryNullableString('dateFrom'),
            'dateTo' => $this->queryNullableString('dateTo'),
            'typeId' => $this->queryNullableString('typeId'),
            'page' => $this->queryInteger('page', 1),
            'perPage' => $this->queryInteger('perPage', 25),
        ]));
    }

    /**
     * @param array<string, string> $parameters
     */
    public function createApplication(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $actor = $auth->requirePermission('evaluations.create');
        $auth->requirePermission('monaguillos.read');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $applicationId = $this->administration($connection)->createApplication(
            $actor['id'],
            $payload,
        );
        JsonResponse::send(['applicationId' => $applicationId], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function showApplication(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $actor = $auth->requirePermission('evaluations.read');
        $auth->requirePermission('monaguillos.read');
        JsonResponse::send($this->administration($connection)->showApplication(
            $parameters['id'] ?? '',
            in_array('evaluations.read_observations', $actor['permissions'], true),
        ));
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateApplication(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('evaluations.update');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $this->administration($connection)->updateApplication(
            $actor['id'],
            $parameters['id'] ?? '',
            $payload,
        );
        JsonResponse::send(['updated' => true]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateApplicationStatus(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('evaluations.close');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $this->assertKnownFields($payload, ['status']);
        $status = $payload['status'] ?? null;
        if (!is_string($status)) {
            throw new ApiException('El estado de la aplicación es obligatorio.', 422);
        }
        $this->administration($connection)->setApplicationStatus(
            $actor['id'],
            $parameters['id'] ?? '',
            $status,
        );
        JsonResponse::send(['status' => $status]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function activeMonaguillos(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $auth->requirePermission('evaluations.read');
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
    public function eligibleParticipants(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $auth->requirePermission('evaluations.read');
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
        $actor = $auth->requirePermission('evaluations.update');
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
    public function saveResult(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $auth = new AuthService($connection, $this->sessions);
        $actor = $auth->requirePermission('evaluations.record_results');
        $auth->requirePermission('evaluations.read');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        JsonResponse::send([
            'result' => $this->administration($connection)->saveResult(
                $actor['id'],
                $parameters['id'] ?? '',
                $parameters['monaguilloId'] ?? '',
                $payload,
                in_array('evaluations.read_observations', $actor['permissions'], true),
            ),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function statistics(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('evaluations.read');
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
        $actor = $auth->requirePermission('evaluations.read');
        $auth->requirePermission('monaguillos.read');
        JsonResponse::send($this->administration($connection)->history(
            $parameters['monaguilloId'] ?? '',
            [
                'dateFrom' => $this->queryNullableString('dateFrom'),
                'dateTo' => $this->queryNullableString('dateTo'),
                'page' => $this->queryInteger('page', 1),
                'perPage' => $this->queryInteger('perPage', 10),
                'typeId' => $this->queryNullableString('typeId'),
            ],
            in_array('evaluations.read_observations', $actor['permissions'], true),
        ));
    }

    private function administration(PDO $connection): EvaluationAdministration
    {
        return new EvaluationAdministration($connection);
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
