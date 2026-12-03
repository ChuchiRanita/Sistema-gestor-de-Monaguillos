<?php

declare(strict_types=1);

use App\Http\Controllers\AuthController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\DatabaseHealthController;
use App\Http\Controllers\MonaguillosController;
use App\Http\Controllers\UsersController;
use App\Http\Router;
use App\Infrastructure\Database\MigrationRunner;
use App\Security\SessionManager;

$router = new Router();
$healthController = new HealthController();
$sessions = new SessionManager();
$authController = new AuthController($sessions);
$monaguillosController = new MonaguillosController($sessions);
$usersController = new UsersController($sessions);
$databaseHealthController = new DatabaseHealthController(
    new MigrationRunner(dirname(__DIR__, 2) . '/database/migrations'),
);

$router->get('/api/health', [$healthController, 'show']);
$router->get('/api/health/database', [$databaseHealthController, 'show']);
$router->get('/api/auth/me', [$authController, 'me']);
$router->post('/api/auth/login', [$authController, 'login']);
$router->post('/api/auth/logout', [$authController, 'logout']);
$router->get('/api/monaguillos', [$monaguillosController, 'index']);
$router->post('/api/monaguillos', [$monaguillosController, 'create']);
$router->get('/api/monaguillos/{id}', [$monaguillosController, 'show']);
$router->patch('/api/monaguillos/{id}', [$monaguillosController, 'update']);
$router->patch('/api/monaguillos/{id}/status', [$monaguillosController, 'updateStatus']);
$router->get('/api/monaguillos/{id}/photo', [$monaguillosController, 'photo']);
$router->post('/api/monaguillos/{id}/photo', [$monaguillosController, 'uploadPhoto']);
$router->delete('/api/monaguillos/{id}/photo', [$monaguillosController, 'removePhoto']);
$router->get('/api/users', [$usersController, 'index']);
$router->post('/api/users', [$usersController, 'create']);
$router->patch('/api/users/{id}', [$usersController, 'update']);
$router->post('/api/users/{id}/password', [$usersController, 'resetPassword']);

return $router;
