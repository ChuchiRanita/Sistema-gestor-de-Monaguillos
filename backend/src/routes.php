<?php

declare(strict_types=1);

use App\Http\Controllers\AuthController;
use App\Http\Controllers\AttendanceController;
use App\Http\Controllers\EvaluationsController;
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
$attendanceController = new AttendanceController($sessions);
$evaluationsController = new EvaluationsController($sessions);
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
$router->get('/api/attendance/session-types', [$attendanceController, 'types']);
$router->post('/api/attendance/session-types', [$attendanceController, 'createType']);
$router->get('/api/attendance/sessions', [$attendanceController, 'index']);
$router->post('/api/attendance/sessions', [$attendanceController, 'create']);
$router->get('/api/attendance/sessions/{id}', [$attendanceController, 'show']);
$router->patch('/api/attendance/sessions/{id}', [$attendanceController, 'update']);
$router->patch('/api/attendance/sessions/{id}/status', [$attendanceController, 'updateStatus']);
$router->get(
    '/api/attendance/sessions/{id}/eligible-participants',
    [$attendanceController, 'eligibleParticipants'],
);
$router->post(
    '/api/attendance/sessions/{id}/participants',
    [$attendanceController, 'addParticipant'],
);
$router->patch(
    '/api/attendance/sessions/{id}/records',
    [$attendanceController, 'saveRecords'],
);
$router->get('/api/attendance/statistics', [$attendanceController, 'statistics']);
$router->get(
    '/api/attendance/monaguillos/{monaguilloId}/history',
    [$attendanceController, 'history'],
);
$router->get('/api/evaluations/types', [$evaluationsController, 'types']);
$router->post('/api/evaluations/types', [$evaluationsController, 'createType']);
$router->patch('/api/evaluations/types/{id}', [$evaluationsController, 'updateType']);
$router->get('/api/evaluations/templates', [$evaluationsController, 'templates']);
$router->post('/api/evaluations/templates', [$evaluationsController, 'createTemplate']);
$router->patch('/api/evaluations/templates/{id}', [$evaluationsController, 'updateTemplate']);
$router->get('/api/evaluations/applications', [$evaluationsController, 'applications']);
$router->post('/api/evaluations/applications', [$evaluationsController, 'createApplication']);
$router->get('/api/evaluations/applications/{id}', [$evaluationsController, 'showApplication']);
$router->patch('/api/evaluations/applications/{id}', [$evaluationsController, 'updateApplication']);
$router->patch(
    '/api/evaluations/applications/{id}/status',
    [$evaluationsController, 'updateApplicationStatus'],
);
$router->get(
    '/api/evaluations/applications/{id}/eligible-participants',
    [$evaluationsController, 'eligibleParticipants'],
);
$router->post(
    '/api/evaluations/applications/{id}/participants',
    [$evaluationsController, 'addParticipant'],
);
$router->patch(
    '/api/evaluations/applications/{id}/participants/{monaguilloId}/result',
    [$evaluationsController, 'saveResult'],
);
$router->get('/api/evaluations/monaguillos', [$evaluationsController, 'activeMonaguillos']);
$router->get('/api/evaluations/statistics', [$evaluationsController, 'statistics']);
$router->get(
    '/api/evaluations/monaguillos/{monaguilloId}/history',
    [$evaluationsController, 'history'],
);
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
