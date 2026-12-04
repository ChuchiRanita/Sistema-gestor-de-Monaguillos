<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Infrastructure\CoordinationSettingsAdministration;
use App\Infrastructure\Database\ConnectionFactory;
use App\Security\AuthService;
use App\Security\CsrfProtection;
use App\Security\SessionManager;

final class SettingsController
{
    private readonly CsrfProtection $csrfProtection;

    public function __construct(private readonly SessionManager $sessions)
    {
        $this->csrfProtection = new CsrfProtection();
    }

    /**
     * @param array<string, string> $parameters
     */
    public function coordination(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();

        if ((new AuthService($connection, $this->sessions))->currentUser() === null) {
            throw new ApiException('La sesión no está autenticada.', 401);
        }

        JsonResponse::send([
            'settings' => (new CoordinationSettingsAdministration($connection))->current(),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateCoordination(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('catalogs.manage');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);

        if (
            array_diff(array_keys($payload), ['organizationName']) !== []
            || !array_key_exists('organizationName', $payload)
        ) {
            throw new ApiException('Indica el nombre de la coordinación.', 422);
        }

        JsonResponse::send([
            'settings' => (new CoordinationSettingsAdministration($connection))->save(
                $actor['id'],
                $payload['organizationName'],
            ),
        ]);
    }
}
