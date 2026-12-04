<?php

declare(strict_types=1);

use App\Config\StoragePath;
use App\Infrastructure\PrivateStorageDirectory;

require dirname(__DIR__) . '/src/bootstrap.php';

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "Run this storage check from PHP CLI only.\n");
    exit(2);
}

$documentRoot = null;
foreach (array_slice($argv, 1) as $argument) {
    if (str_starts_with($argument, '--document-root=')) {
        if ($documentRoot !== null) {
            fwrite(STDERR, "Specify --document-root only once.\n");
            exit(2);
        }
        $documentRoot = substr($argument, strlen('--document-root='));
        continue;
    }

    fwrite(STDERR, "Usage: php backend/bin/check-storage.php --document-root=ABSOLUTE_PATH\n");
    exit(2);
}

if (!is_string($documentRoot) || $documentRoot === '' || !is_dir($documentRoot)) {
    fwrite(STDERR, "The existing public document root must be provided.\n");
    exit(2);
}

try {
    $_SERVER['DOCUMENT_ROOT'] = $documentRoot;
    $applicationPublicDirectory = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'public';
    $storageRoot = StoragePath::root();

    foreach ([
        $storageRoot,
        $storageRoot . DIRECTORY_SEPARATOR . 'monaguillos',
        $storageRoot . DIRECTORY_SEPARATOR . 'backups',
    ] as $directory) {
        PrivateStorageDirectory::ensure($directory, $applicationPublicDirectory);
        verifyReadWrite($directory);
    }

    fwrite(STDOUT, "Private storage path, photos directory, and backups directory passed.\n");
} catch (Throwable $exception) {
    error_log('Private storage check failed (' . $exception::class . ').');
    fwrite(STDERR, 'Private storage check failed: ' . $exception->getMessage() . "\n");
    exit(1);
}

function verifyReadWrite(string $directory): void
{
    $probePath = $directory . DIRECTORY_SEPARATOR . '.storage-check-' . bin2hex(random_bytes(16));
    $handle = @fopen($probePath, 'x+b');

    if (!is_resource($handle)) {
        throw new RuntimeException('PHP cannot create a private storage probe file.');
    }

    $probeRemoved = false;
    try {
        $contents = random_bytes(32);
        if (fwrite($handle, $contents) !== strlen($contents) || !fflush($handle)) {
            throw new RuntimeException('PHP cannot write to private storage.');
        }
        rewind($handle);
        $readContents = fread($handle, strlen($contents));
        if (!is_string($readContents) || !hash_equals($contents, $readContents)) {
            throw new RuntimeException('PHP cannot read back from private storage.');
        }
    } finally {
        fclose($handle);
        $probeRemoved = @unlink($probePath);
    }

    if (!$probeRemoved) {
        throw new RuntimeException('PHP could not remove its private storage probe file.');
    }
}
