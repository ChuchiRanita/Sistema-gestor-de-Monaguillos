<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\JsonResponse;
use App\Infrastructure\AuditLogAdministration;
use App\Infrastructure\Database\ConnectionFactory;
use App\Security\AuthService;
use App\Security\SessionManager;

final class AuditController
{
    public function __construct(private readonly SessionManager $sessions)
    {
    }

    /**
     * @param array<string, string> $parameters
     */
    public function index(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('audit.read');

        JsonResponse::send((new AuditLogAdministration($connection))->list($_GET));
    }
}
