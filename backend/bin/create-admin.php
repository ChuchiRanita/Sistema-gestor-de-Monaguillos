<?php

declare(strict_types=1);

use App\Http\ApiException;
use App\Infrastructure\Database\ConnectionFactory;
use App\Infrastructure\Users\UserAdministration;

require dirname(__DIR__) . '/src/bootstrap.php';

final class SetupInputException extends RuntimeException
{
}

try {
    $administration = new UserAdministration(ConnectionFactory::create());

    if ($administration->hasAdministrator()) {
        fwrite(STDERR, "An administrator already exists. No account was changed.\n");
        exit(1);
    }

    fwrite(STDOUT, "Create the first administrator\n");
    fwrite(STDOUT, "Username (3-120 characters): ");
    $username = fgets(STDIN);

    if ($username === false) {
        throw new SetupInputException('No username was received.');
    }

    $username = trim($username);

    if (!preg_match('/^[A-Za-z0-9._-]{3,120}$/', $username)) {
        throw new SetupInputException(
            'Username must use 3-120 letters, numbers, dot, underscore or hyphen.',
        );
    }

    $password = readHiddenPassword('Password');
    $confirmation = readHiddenPassword('Confirm password');

    if ($password === '' || !hash_equals($password, $confirmation)) {
        throw new SetupInputException('Passwords were empty or did not match.');
    }

    $user = $administration->createFirstAdministrator($username, $password);
    $password = '';
    $confirmation = '';

    fwrite(STDOUT, "Administrator created: {$user['username']}\n");
} catch (ApiException $exception) {
    fwrite(STDERR, $exception->getMessage() . "\n");
    exit(1);
} catch (SetupInputException $exception) {
    fwrite(STDERR, $exception->getMessage() . "\n");
    exit(1);
} catch (Throwable $exception) {
    error_log('Initial administrator setup failed (' . $exception::class . ').');
    fwrite(STDERR, "Administrator setup failed. Check the database configuration and try again.\n");
    exit(1);
}

function readHiddenPassword(string $prompt): string
{
    if (PHP_OS_FAMILY === 'Windows') {
        $disabledFunctions = explode(',', (string) ini_get('disable_functions'));
        $disabledFunctions = array_map('trim', $disabledFunctions);

        if (!function_exists('proc_open') || in_array('proc_open', $disabledFunctions, true)) {
            throw new SetupInputException('Secure password input is unavailable in this PHP CLI.');
        }

        $powershellScript = '$ErrorActionPreference = "Stop"; '
            . '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; '
            . '$OutputEncoding = [System.Text.Encoding]::UTF8; '
            . '$secure = Read-Host -Prompt ' . json_encode($prompt) . ' -AsSecureString; '
            . '$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure); '
            . 'try { Write-Output ("__PASSWORD__:" + [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)) } '
            . 'finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }';
        $process = proc_open(
            ['powershell.exe', '-NoProfile', '-Command', $powershellScript],
            [
                0 => STDIN,
                1 => ['pipe', 'w'],
                2 => ['pipe', 'w'],
            ],
            $pipes,
            null,
            null,
            ['bypass_shell' => true],
        );

        if (!is_resource($process)) {
            throw new SetupInputException('Could not start PowerShell for hidden password input.');
        }

        $output = stream_get_contents($pipes[1]);
        $errors = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        $exitCode = proc_close($process);

        if (
            $exitCode !== 0
            || !is_string($output)
            || !is_string($errors)
            || preg_match('/__PASSWORD__:([^\r\n]*)/', $output . $errors, $matches) !== 1
        ) {
            throw new SetupInputException(
                'PowerShell could not read the hidden password. Run this command from an interactive terminal.',
            );
        }

        return $matches[1];
    }

    $terminalState = shell_exec('stty -g 2>/dev/null');

    if (!is_string($terminalState) || trim($terminalState) === '') {
        throw new SetupInputException('Run this command from an interactive terminal.');
    }

    fwrite(STDOUT, $prompt . ' (input hidden): ');
    shell_exec('stty -echo');

    try {
        $password = fgets(STDIN);
    } finally {
        shell_exec('stty ' . escapeshellarg(trim($terminalState)));
        fwrite(STDOUT, PHP_EOL);
    }

    if ($password === false) {
        throw new SetupInputException('No password was received.');
    }

    return rtrim($password, "\r\n");
}
