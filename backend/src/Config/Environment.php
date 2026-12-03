<?php

declare(strict_types=1);

namespace App\Config;

use RuntimeException;

final class Environment
{
    private static bool $loaded = false;

    public static function load(string $path): void
    {
        if (self::$loaded) {
            return;
        }

        self::$loaded = true;

        if (!is_file($path)) {
            return;
        }

        $lines = file($path, FILE_IGNORE_NEW_LINES);

        if ($lines === false) {
            throw new RuntimeException('Unable to read application environment configuration.');
        }

        foreach ($lines as $line) {
            $line = trim($line);

            if ($line === '' || str_starts_with($line, '#')) {
                continue;
            }

            $separator = strpos($line, '=');

            if ($separator === false) {
                throw new RuntimeException('Invalid application environment configuration.');
            }

            $name = trim(substr($line, 0, $separator));
            $value = trim(substr($line, $separator + 1));

            if (!preg_match('/^[A-Z][A-Z0-9_]*$/', $name)) {
                throw new RuntimeException('Invalid application environment configuration.');
            }

            if (strlen($value) >= 2) {
                $firstCharacter = $value[0];
                $lastCharacter = $value[strlen($value) - 1];

                if (
                    ($firstCharacter === '"' && $lastCharacter === '"')
                    || ($firstCharacter === "'" && $lastCharacter === "'")
                ) {
                    $value = substr($value, 1, -1);
                }
            }

            if (getenv($name) === false) {
                putenv($name . '=' . $value);
            }
        }
    }

    public static function get(string $name, ?string $default = null): ?string
    {
        $value = getenv($name);

        return $value === false ? $default : $value;
    }

    public static function required(string $name): string
    {
        $value = self::get($name);

        if ($value === null || trim($value) === '') {
            throw new RuntimeException('A required application setting is missing.');
        }

        return $value;
    }
}
