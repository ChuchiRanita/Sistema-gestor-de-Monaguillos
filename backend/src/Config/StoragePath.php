<?php

declare(strict_types=1);

namespace App\Config;

use RuntimeException;

final class StoragePath
{
    public static function root(): string
    {
        $path = trim(Environment::required('APP_STORAGE_PATH'));
        $isAbsolute = DIRECTORY_SEPARATOR === '\\'
            ? preg_match('/^(?:[A-Za-z]:[\\\\\/]|\\\\\\\\)/', $path) === 1
            : str_starts_with($path, DIRECTORY_SEPARATOR);

        if (
            !$isAbsolute
            || preg_match('~(?:^|[\\\\/])\.\.(?:[\\\\/]|$)~', $path) === 1
        ) {
            throw new RuntimeException(
                'APP_STORAGE_PATH must be an absolute path without parent traversal.',
            );
        }

        $root = rtrim($path, "\\/");

        if ($root === '' || preg_match('/^[A-Za-z]:$/', $root) === 1) {
            throw new RuntimeException('APP_STORAGE_PATH must name a private directory.');
        }

        if (is_link($root)) {
            throw new RuntimeException('APP_STORAGE_PATH must not be a symbolic link.');
        }

        return $root;
    }
}
