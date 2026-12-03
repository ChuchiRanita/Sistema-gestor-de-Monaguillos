<?php

declare(strict_types=1);

namespace App\Security;

use App\Http\ApiException;

final class CsrfProtection
{
    public function assertValid(SessionManager $sessions): void
    {
        $expectedToken = $sessions->csrfToken();
        $providedToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

        if (
            !is_string($providedToken)
            || !hash_equals($expectedToken, $providedToken)
        ) {
            throw new ApiException('Invalid CSRF token.', 403);
        }
    }
}
