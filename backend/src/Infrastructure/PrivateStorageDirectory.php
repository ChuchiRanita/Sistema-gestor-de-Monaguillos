<?php

declare(strict_types=1);

namespace App\Infrastructure;

use RuntimeException;

final class PrivateStorageDirectory
{
    public static function ensure(string $directory, string $applicationPublicDirectory): void
    {
        if (is_link($directory)) {
            throw new RuntimeException('Private storage must not use symbolic links.');
        }

        self::assertOutsidePublic($directory, $applicationPublicDirectory);

        if (
            !is_dir($directory)
            && !@mkdir($directory, 0700, true)
            && !is_dir($directory)
        ) {
            throw new RuntimeException('Unable to create private storage.');
        }

        self::assertPrivate($directory, $applicationPublicDirectory);
    }

    public static function assertPrivate(
        string $directory,
        string $applicationPublicDirectory,
    ): void {
        if (is_link($directory)) {
            throw new RuntimeException('Private storage must not use symbolic links.');
        }

        $directoryRealPath = realpath($directory);

        if ($directoryRealPath === false) {
            throw new RuntimeException('Unable to verify private storage.');
        }

        self::assertOutsidePublic($directoryRealPath, $applicationPublicDirectory);
    }

    private static function assertOutsidePublic(
        string $directory,
        string $applicationPublicDirectory,
    ): void {
        $existingPath = $directory;

        while (!file_exists($existingPath)) {
            if (is_link($existingPath)) {
                throw new RuntimeException('Private storage must not use symbolic links.');
            }

            $parentPath = dirname($existingPath);

            if ($parentPath === $existingPath) {
                throw new RuntimeException('Unable to verify private storage.');
            }

            $existingPath = $parentPath;
        }

        $existingRealPath = realpath($existingPath);
        $documentRoot = $_SERVER['DOCUMENT_ROOT'] ?? '';

        if (!is_string($documentRoot) || trim($documentRoot) === '') {
            $documentRoot = $applicationPublicDirectory;
        }

        if ($existingRealPath === false) {
            throw new RuntimeException('Unable to verify private storage.');
        }

        foreach (array_unique([$applicationPublicDirectory, $documentRoot]) as $publicPath) {
            $publicRealPath = realpath($publicPath);

            if ($publicRealPath === false) {
                throw new RuntimeException('Unable to verify the public directory.');
            }

            $existingPrefix = rtrim($existingRealPath, "\\/") . DIRECTORY_SEPARATOR;
            $publicPrefix = rtrim($publicRealPath, "\\/") . DIRECTORY_SEPARATOR;

            if (str_starts_with(strtolower($existingPrefix), strtolower($publicPrefix))) {
                throw new RuntimeException('Private storage must be outside the public directory.');
            }
        }
    }
}
