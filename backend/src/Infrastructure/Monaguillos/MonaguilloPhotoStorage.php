<?php

declare(strict_types=1);

namespace App\Infrastructure\Monaguillos;

use App\Http\ApiException;
use App\Support\Uuid;
use finfo;
use RuntimeException;

final class MonaguilloPhotoStorage
{
    private const MAX_SIZE = 2097152;

    /**
     * @var array<string, list<string>>
     */
    private const MIME_EXTENSIONS = [
        'image/jpeg' => ['jpg', 'jpeg'],
        'image/png' => ['png'],
        'image/webp' => ['webp'],
    ];

    private readonly string $directory;

    public function __construct()
    {
        $this->directory = dirname(__DIR__, 3)
            . DIRECTORY_SEPARATOR . 'storage'
            . DIRECTORY_SEPARATOR . 'monaguillos';
    }

    /**
     * @param array<string, mixed> $upload
     * @return array{key: string, mime: string}
     */
    public function store(array $upload): array
    {
        $error = $upload['error'] ?? UPLOAD_ERR_NO_FILE;

        if (!is_int($error) || $error !== UPLOAD_ERR_OK) {
            if ($error === UPLOAD_ERR_INI_SIZE || $error === UPLOAD_ERR_FORM_SIZE) {
                throw new ApiException('La fotografía supera el tamaño permitido.', 413);
            }

            throw new ApiException('No se pudo recibir la fotografía.', 422);
        }

        $temporaryPath = $upload['tmp_name'] ?? null;
        $originalName = $upload['name'] ?? null;

        if (
            !is_string($temporaryPath)
            || !is_string($originalName)
            || !is_uploaded_file($temporaryPath)
        ) {
            throw new ApiException('El archivo de fotografía no es válido.', 422);
        }

        $size = filesize($temporaryPath);

        if ($size === false || $size < 1 || $size > self::MAX_SIZE) {
            throw new ApiException('La fotografía debe pesar como máximo 2 MB.', 422);
        }

        $extension = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
        $fileInfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $fileInfo->file($temporaryPath);
        $image = @getimagesize($temporaryPath);

        if (
            !is_string($mime)
            || !isset(self::MIME_EXTENSIONS[$mime])
            || !in_array($extension, self::MIME_EXTENSIONS[$mime], true)
            || !is_array($image)
            || ($image['mime'] ?? null) !== $mime
            || (int) ($image[0] ?? 0) < 1
            || (int) ($image[1] ?? 0) < 1
            || (int) $image[0] > 6000
            || (int) $image[1] > 6000
        ) {
            throw new ApiException(
                'Usa una imagen JPG, PNG o WebP válida, de hasta 6000 px por lado.',
                422,
            );
        }

        $this->ensureDirectory();
        $key = Uuid::v4();
        $destination = $this->pathFor($key);

        if (!move_uploaded_file($temporaryPath, $destination)) {
            throw new RuntimeException('Unable to store a monaguillo photo.');
        }

        if (!chmod($destination, 0600)) {
            @unlink($destination);
            throw new RuntimeException('Unable to secure a monaguillo photo.');
        }

        return ['key' => $key, 'mime' => $mime];
    }

    /**
     * @return array{content: string, mime: string}|null
     */
    public function read(string $key, string $mime): ?array
    {
        if (!isset(self::MIME_EXTENSIONS[$mime])) {
            throw new RuntimeException('Stored monaguillo photo metadata is invalid.');
        }

        $path = $this->pathFor($key);

        if (!is_file($path)) {
            return null;
        }

        $content = file_get_contents($path);

        if ($content === false) {
            throw new RuntimeException('Unable to read a monaguillo photo.');
        }

        return ['content' => $content, 'mime' => $mime];
    }

    public function delete(string $key): bool
    {
        $path = $this->pathFor($key);

        return !is_file($path) || unlink($path);
    }

    private function ensureDirectory(): void
    {
        if (is_link($this->directory)) {
            throw new RuntimeException('Monaguillo photo storage must not be a symbolic link.');
        }

        if (
            !is_dir($this->directory)
            && !@mkdir($this->directory, 0700, true)
            && !is_dir($this->directory)
        ) {
            throw new RuntimeException('Unable to create monaguillo photo storage.');
        }

        if (!is_writable($this->directory)) {
            throw new RuntimeException('Monaguillo photo storage is not writable.');
        }
    }

    private function pathFor(string $key): string
    {
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $key)) {
            throw new RuntimeException('Stored monaguillo photo identifier is invalid.');
        }

        return $this->directory . DIRECTORY_SEPARATOR . strtolower($key);
    }
}
