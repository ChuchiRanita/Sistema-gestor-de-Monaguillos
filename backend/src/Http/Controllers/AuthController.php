<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Infrastructure\Database\ConnectionFactory;
use App\Security\AuthService;
use App\Security\CsrfProtection;
use App\Security\SessionManager;

final class AuthController
{
    private readonly CsrfProtection $csrfProtection;

    public function __construct(private readonly SessionManager $sessions)
    {
        $this->csrfProtection = new CsrfProtection();
    }

    /**
     * @param array<string, string> $parameters
     */
    public function me(array $parameters = []): void
    {
        $this->sessions->start();
        $auth = new AuthService(ConnectionFactory::create(), $this->sessions);
        $user = $auth->currentUser();

        JsonResponse::send([
            'authenticated' => $user !== null,
            'user' => $user,
            'csrfToken' => $this->sessions->csrfToken(),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function login(array $parameters = []): void
    {
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $username = $payload['username'] ?? null;
        $password = $payload['password'] ?? null;

        if (
            !is_string($username)
            || trim($username) === ''
            || strlen($username) > 120
            || !is_string($password)
            || $password === ''
            || strlen($password) > 72
            || str_contains($password, "\0")
        ) {
            throw new ApiException('Username or password is invalid.', 422);
        }

        $auth = new AuthService(ConnectionFactory::create(), $this->sessions);
        $user = $auth->login($username, $password);

        JsonResponse::send([
            'authenticated' => true,
            'user' => $user,
            'csrfToken' => $this->sessions->csrfToken(),
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function logout(array $parameters = []): void
    {
        $this->csrfProtection->assertValid($this->sessions);
        $this->sessions->destroy();

        JsonResponse::send(['loggedOut' => true]);
    }
}
