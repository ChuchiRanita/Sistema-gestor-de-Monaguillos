<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\JsonResponse;

final class HealthController
{
    /**
     * @param array<string, string> $parameters
     */
    public function show(array $parameters = []): void
    {
        JsonResponse::send([
            'status' => 'ok',
            'service' => 'coordinacion-monaguillos-api',
        ]);
    }
}
