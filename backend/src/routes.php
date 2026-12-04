<?php

declare(strict_types=1);

use App\Http\Controllers\AuthController;
use App\Http\Controllers\AuditController;
use App\Http\Controllers\BackupController;
use App\Http\Controllers\AttendanceController;
use App\Http\Controllers\CelebrationsController;
use App\Http\Controllers\EvaluationsController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\DatabaseHealthController;
use App\Http\Controllers\MassSchedulesController;
use App\Http\Controllers\MonaguillosController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\UsersController;
use App\Http\Router;
use App\Infrastructure\Database\MigrationRunner;
use App\Security\SessionManager;

$router = new Router();
$healthController = new HealthController();
$sessions = new SessionManager();
$authController = new AuthController($sessions);
$auditController = new AuditController($sessions);
$backupController = new BackupController($sessions);
$attendanceController = new AttendanceController($sessions);
$celebrationsController = new CelebrationsController($sessions);
$massSchedulesController = new MassSchedulesController($sessions);
$evaluationsController = new EvaluationsController($sessions);
$monaguillosController = new MonaguillosController($sessions);
$settingsController = new SettingsController($sessions);
$usersController = new UsersController($sessions);
$databaseHealthController = new DatabaseHealthController(
    new MigrationRunner(dirname(__DIR__, 2) . '/database/migrations'),
);

$router->get('/api/health', [$healthController, 'show']);
$router->get('/api/health/database', [$databaseHealthController, 'show']);
$router->get('/api/auth/me', [$authController, 'me']);
$router->get('/api/audit', [$auditController, 'index']);
$router->get('/api/backups', [$backupController, 'index']);
$router->post('/api/backups', [$backupController, 'create']);
$router->post(
    '/api/backups/{id}/restore-record',
    [$backupController, 'recordManualRestore'],
);
$router->get('/api/backups/{id}/download', [$backupController, 'download']);
$router->delete('/api/backups/{id}', [$backupController, 'delete']);
$router->post('/api/auth/login', [$authController, 'login']);
$router->post('/api/auth/logout', [$authController, 'logout']);
$router->get('/api/settings/coordination', [$settingsController, 'coordination']);
$router->patch(
    '/api/settings/coordination',
    [$settingsController, 'updateCoordination'],
);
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
$router->get('/api/celebrations/types', [$celebrationsController, 'types']);
$router->post('/api/celebrations/types', [$celebrationsController, 'createType']);
$router->patch('/api/celebrations/types/{id}', [$celebrationsController, 'updateType']);
$router->get('/api/celebrations/roles', [$celebrationsController, 'roles']);
$router->post('/api/celebrations/roles', [$celebrationsController, 'createRole']);
$router->patch('/api/celebrations/roles/{id}', [$celebrationsController, 'updateRole']);
$router->get(
    '/api/celebrations/monaguillos/{monaguilloId}/history',
    [$celebrationsController, 'history'],
);
$router->get(
    '/api/celebrations/monaguillos',
    [$celebrationsController, 'activeMonaguillos'],
);
$router->get('/api/celebrations', [$celebrationsController, 'index']);
$router->post('/api/celebrations', [$celebrationsController, 'create']);
$router->get('/api/celebrations/{id}', [$celebrationsController, 'show']);
$router->patch('/api/celebrations/{id}', [$celebrationsController, 'update']);
$router->patch(
    '/api/celebrations/{id}/status',
    [$celebrationsController, 'updateStatus'],
);
$router->patch(
    '/api/celebrations/{id}/requirements',
    [$celebrationsController, 'updateRequirements'],
);
$router->post(
    '/api/celebrations/{id}/assignments',
    [$celebrationsController, 'createAssignment'],
);
$router->delete(
    '/api/celebrations/{id}/assignments/{assignmentId}',
    [$celebrationsController, 'removeAssignment'],
);
$router->get('/api/mass-schedules/services', [$massSchedulesController, 'services']);
$router->post('/api/mass-schedules/services', [$massSchedulesController, 'createService']);
$router->patch('/api/mass-schedules/services/{id}', [$massSchedulesController, 'updateService']);
$router->get('/api/mass-schedules/periods', [$massSchedulesController, 'periods']);
$router->post('/api/mass-schedules/periods', [$massSchedulesController, 'createPeriod']);
$router->patch('/api/mass-schedules/periods/{id}', [$massSchedulesController, 'updatePeriod']);
$router->delete('/api/mass-schedules/periods/{id}', [$massSchedulesController, 'deletePeriod']);
$router->get('/api/mass-schedules/periods/{id}', [$massSchedulesController, 'showPeriod']);
$router->get('/api/mass-schedules/monaguillos', [$massSchedulesController, 'activeMonaguillos']);
$router->get(
    '/api/mass-schedules/monaguillos/{monaguilloId}/history',
    [$massSchedulesController, 'history'],
);
$router->get('/api/mass-schedules', [$massSchedulesController, 'current']);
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
