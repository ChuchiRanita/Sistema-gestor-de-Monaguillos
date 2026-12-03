<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Infrastructure\Database\ConnectionFactory;
use App\Infrastructure\Users\UserAdministration;
use App\Security\AuthService;
use App\Security\CsrfProtection;
use App\Security\SessionManager;

final class UsersController
{
    private readonly CsrfProtection $csrfProtection;

    public function __construct(private readonly SessionManager $sessions)
    {
        $this->csrfProtection = new CsrfProtection();
    }

    /**
     * @param array<string, string> $parameters
     */
    public function index(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('users.read');
        $users = (new UserAdministration($connection))->listUsers();

        JsonResponse::send($users);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function create(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))->requirePermission('users.manage');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);

        if (
            !isset($payload['username'], $payload['password'], $payload['roleId'])
            || !is_string($payload['username'])
            || !is_string($payload['password'])
            || !is_string($payload['roleId'])
        ) {
            throw new ApiException('Username, password and role are required.', 422);
        }

        $user = (new UserAdministration($connection))->createUser(
            $actor['id'],
            $payload['username'],
            $payload['password'],
            $payload['roleId'],
        );

        JsonResponse::send(['user' => $user], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function update(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))->requirePermission('users.manage');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);

        $user = (new UserAdministration($connection))->updateUser(
            $actor['id'],
            $parameters['id'] ?? '',
            $payload,
        );

        JsonResponse::send(['user' => $user]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function resetPassword(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))->requirePermission('users.manage');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $password = $payload['password'] ?? null;

        if (!is_string($password)) {
            throw new ApiException('Password is required.', 422);
        }

        (new UserAdministration($connection))->resetPassword(
            $actor['id'],
            $parameters['id'] ?? '',
            $password,
        );

        JsonResponse::send(['passwordReset' => true]);
    }
}
