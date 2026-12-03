<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Infrastructure\Database\ConnectionFactory;
use App\Infrastructure\Monaguillos\MonaguilloAdministration;
use App\Infrastructure\Monaguillos\MonaguilloPhotoStorage;
use App\Security\AuthService;
use App\Security\CsrfProtection;
use App\Security\SessionManager;
use PDO;

final class MonaguillosController
{
    private readonly CsrfProtection $csrfProtection;
    private readonly MonaguilloPhotoStorage $photos;

    public function __construct(private readonly SessionManager $sessions)
    {
        $this->csrfProtection = new CsrfProtection();
        $this->photos = new MonaguilloPhotoStorage();
    }

    /**
     * @param array<string, string> $parameters
     */
    public function index(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))->requirePermission('monaguillos.read');
        $result = $this->administration($connection)->listRecords(
            $this->queryString('search', ''),
            $this->queryString('status', 'active'),
            $this->queryInteger('page', 1),
            $this->queryInteger('perPage', 25),
        );

        JsonResponse::send($result);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function show(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('monaguillos.read');
        $profile = $this->administration($connection)->find(
            $parameters['id'] ?? '',
            in_array('monaguillos.read_contact', $actor['permissions'], true),
            in_array('monaguillos.read_photo', $actor['permissions'], true),
        );

        JsonResponse::send(['monaguillo' => $profile]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function create(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('monaguillos.create');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $this->assertContactPermission($actor['permissions'], $payload);

        $administration = $this->administration($connection);
        $id = $administration->create($actor['id'], $payload);
        $profile = $administration->find(
            $id,
            in_array('monaguillos.read_contact', $actor['permissions'], true),
            in_array('monaguillos.read_photo', $actor['permissions'], true),
        );

        JsonResponse::send(['monaguillo' => $profile], 201);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function update(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('monaguillos.update');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        $this->assertContactPermission($actor['permissions'], $payload);

        $administration = $this->administration($connection);
        $id = $parameters['id'] ?? '';
        $administration->update($actor['id'], $id, $payload);
        $profile = $administration->find(
            $id,
            in_array('monaguillos.read_contact', $actor['permissions'], true),
            in_array('monaguillos.read_photo', $actor['permissions'], true),
        );

        JsonResponse::send(['monaguillo' => $profile]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function updateStatus(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('monaguillos.manage_status');
        $payload = Request::jsonBody();
        $this->csrfProtection->assertValid($this->sessions);
        if (array_diff(array_keys($payload), ['isActive', 'effectiveDate']) !== []) {
            throw new ApiException('La solicitud de cambio de estado contiene campos no permitidos.', 422);
        }
        $isActive = $payload['isActive'] ?? null;

        if (!is_bool($isActive)) {
            throw new ApiException('El estado activo debe ser verdadero o falso.', 422);
        }
        $effectiveDate = $payload['effectiveDate'] ?? null;
        if ($effectiveDate !== null && !is_string($effectiveDate)) {
            throw new ApiException('La fecha efectiva debe ser una fecha válida.', 422);
        }

        $administration = $this->administration($connection);
        $id = $parameters['id'] ?? '';
        $administration->setActive($actor['id'], $id, $isActive, $effectiveDate);
        $profile = $administration->find(
            $id,
            in_array('monaguillos.read_contact', $actor['permissions'], true),
            in_array('monaguillos.read_photo', $actor['permissions'], true),
        );

        JsonResponse::send(['monaguillo' => $profile]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function uploadPhoto(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('monaguillos.update');
        $this->csrfProtection->assertValid($this->sessions);
        $file = $_FILES['photo'] ?? null;

        if (!is_array($file)) {
            throw new ApiException('Selecciona una fotografía para subir.', 422);
        }

        $result = $this->administration($connection)->uploadPhoto(
            $actor['id'],
            $parameters['id'] ?? '',
            $file,
        );

        JsonResponse::send([
            'photoUrl' => '/api/monaguillos/' . rawurlencode($parameters['id'] ?? '') . '/photo',
            'cleanupWarning' => $result['cleanupWarning'],
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function removePhoto(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        $actor = (new AuthService($connection, $this->sessions))
            ->requirePermission('monaguillos.update');
        $this->csrfProtection->assertValid($this->sessions);
        $result = $this->administration($connection)->removePhoto(
            $actor['id'],
            $parameters['id'] ?? '',
        );

        JsonResponse::send([
            'photoRemoved' => true,
            'cleanupWarning' => $result['cleanupWarning'],
        ]);
    }

    /**
     * @param array<string, string> $parameters
     */
    public function photo(array $parameters = []): void
    {
        $connection = ConnectionFactory::create();
        (new AuthService($connection, $this->sessions))
            ->requirePermission('monaguillos.read_photo');
        $photo = $this->administration($connection)->readPhoto($parameters['id'] ?? '');
        $extension = match ($photo['mime']) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => throw new ApiException('La fotografía no está disponible.', 404),
        };

        http_response_code(200);
        header('Content-Type: ' . $photo['mime']);
        header('Content-Length: ' . strlen($photo['content']));
        header('Content-Disposition: inline; filename="monaguillo.' . $extension . '"');
        header('Cache-Control: private, no-store');
        header('Content-Security-Policy: default-src \'none\'; sandbox');
        header('X-Content-Type-Options: nosniff');
        echo $photo['content'];
    }

    /**
     * @param array<string, mixed> $payload
     * @param list<string> $permissions
     */
    private function assertContactPermission(array $permissions, array $payload): void
    {
        if (
            (array_key_exists('guardianName', $payload) || array_key_exists('guardianPhone', $payload))
            && !in_array('monaguillos.read_contact', $permissions, true)
        ) {
            throw new ApiException('No tienes permiso para consultar o modificar el contacto del tutor.', 403);
        }
    }

    private function administration(PDO $connection): MonaguilloAdministration
    {
        return new MonaguilloAdministration($connection, $this->photos);
    }

    private function queryString(string $name, string $default): string
    {
        $value = $_GET[$name] ?? $default;

        if (!is_string($value)) {
            throw new ApiException('Un parámetro de consulta no es válido.', 422);
        }

        return $value;
    }

    private function queryInteger(string $name, int $default): int
    {
        $value = $_GET[$name] ?? (string) $default;

        if (!is_string($value) || !ctype_digit($value)) {
            throw new ApiException('Un parámetro de paginación no es válido.', 422);
        }

        return (int) $value;
    }
}
