<?php

declare(strict_types=1);

use App\Http\JsonResponse;
use App\Http\ApiException;

ini_set('display_errors', '0');
error_reporting(E_ALL);

set_exception_handler(static function (Throwable $exception): void {
    if ($exception instanceof ApiException) {
        JsonResponse::error($exception->getMessage(), $exception->statusCode);
        return;
    }

    error_log('Unhandled application exception (' . $exception::class . ').');
    JsonResponse::error('Internal server error', 500);
});

require __DIR__ . '/../src/bootstrap.php';

$router = require __DIR__ . '/../src/routes.php';
$router->dispatch(
    $_SERVER['REQUEST_METHOD'] ?? 'GET',
    $_SERVER['REQUEST_URI'] ?? '/',
);
