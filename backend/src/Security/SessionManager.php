<?php

declare(strict_types=1);

namespace App\Security;

use App\Config\Environment;
use RuntimeException;

final class SessionManager
{
    public function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }

        if (headers_sent()) {
            throw new RuntimeException('Session headers were already sent.');
        }

        foreach ([
            'session.use_strict_mode' => '1',
            'session.use_only_cookies' => '1',
            'session.use_trans_sid' => '0',
            'session.cookie_httponly' => '1',
            'session.gc_maxlifetime' => '1800',
        ] as $setting => $value) {
            if (ini_set($setting, $value) === false) {
                throw new RuntimeException('Unable to apply secure session settings.');
            }
        }

        $isHttps = Environment::get('APP_ENV') === 'production'
            || (
                isset($_SERVER['HTTPS'])
                && $_SERVER['HTTPS'] !== ''
                && strtolower((string) $_SERVER['HTTPS']) !== 'off'
            );

        session_name('monaguillos_session');
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'secure' => $isHttps,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);

        if (!session_start()) {
            throw new RuntimeException('Unable to start the application session.');
        }
    }

    public function csrfToken(): string
    {
        $this->start();

        if (!isset($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }

        return $_SESSION['csrf_token'];
    }

    public function rotateCsrfToken(): string
    {
        $this->start();
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        return $_SESSION['csrf_token'];
    }

    public function regenerateId(): void
    {
        $this->start();

        if (!session_regenerate_id(true)) {
            throw new RuntimeException('Unable to renew the application session.');
        }
    }

    public function clearAuthentication(): void
    {
        $this->start();
        unset($_SESSION['user_id'], $_SESSION['auth_version'], $_SESSION['last_activity']);
        $this->regenerateId();
        $this->rotateCsrfToken();
    }

    public function destroy(): void
    {
        if (session_status() !== PHP_SESSION_ACTIVE) {
            return;
        }

        $_SESSION = [];
        $parameters = session_get_cookie_params();

        setcookie(session_name(), '', [
            'expires' => time() - 42000,
            'path' => $parameters['path'] !== '' ? $parameters['path'] : '/',
            'domain' => $parameters['domain'],
            'secure' => $parameters['secure'],
            'httponly' => $parameters['httponly'],
            'samesite' => $parameters['samesite'] ?? 'Lax',
        ]);

        session_destroy();
    }
}
