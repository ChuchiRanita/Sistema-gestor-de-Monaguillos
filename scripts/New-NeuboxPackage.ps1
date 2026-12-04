param(
    [Parameter(Mandatory = $true)]
    [string]$OutputPath
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = Split-Path -Parent $PSScriptRoot
$frontendRoot = Join-Path $repositoryRoot 'frontend'
$distributionDirectory = Join-Path $frontendRoot 'dist'
$outputFullPath = [System.IO.Path]::GetFullPath($OutputPath)
$outputDirectory = Split-Path -Parent $outputFullPath

if (-not (Test-Path -LiteralPath $outputDirectory -PathType Container)) {
    throw 'The output directory must already exist.'
}

if (Test-Path -LiteralPath $outputFullPath) {
    throw 'The output package already exists; choose a new output path.'
}

$stageDirectory = Join-Path ([System.IO.Path]::GetTempPath()) (
    'monaguillos-neubox-' + [guid]::NewGuid().ToString('N')
)
$publicDirectory = Join-Path $stageDirectory 'public_html'
$privateDirectory = Join-Path $stageDirectory 'private_app'
$previousApiBaseUrl = $env:VITE_API_BASE_URL

try {
    Push-Location $frontendRoot
    try {
        $env:VITE_API_BASE_URL = '/api'
        npm run build
        if ($LASTEXITCODE -ne 0) {
            throw 'The frontend production build failed.'
        }
    } finally {
        Pop-Location
        if ($null -eq $previousApiBaseUrl) {
            Remove-Item Env:\VITE_API_BASE_URL -ErrorAction SilentlyContinue
        } else {
            $env:VITE_API_BASE_URL = $previousApiBaseUrl
        }
    }

    if (-not (Test-Path -LiteralPath $distributionDirectory -PathType Container)) {
        throw 'The frontend build did not produce frontend/dist.'
    }

    New-Item -ItemType Directory -Path $publicDirectory, $privateDirectory -Force | Out-Null
    Get-ChildItem -LiteralPath $distributionDirectory -Force |
        Copy-Item -Destination $publicDirectory -Recurse

    $privateBackend = Join-Path $privateDirectory 'backend'
    $privateDatabase = Join-Path $privateDirectory 'database'
    New-Item -ItemType Directory -Path $privateBackend, $privateDatabase | Out-Null
    Copy-Item -LiteralPath (Join-Path $repositoryRoot 'backend\src') -Destination $privateBackend -Recurse
    $privatePublicDirectory = Join-Path $privateBackend 'public'
    New-Item -ItemType Directory -Path $privatePublicDirectory | Out-Null
    Copy-Item -LiteralPath (Join-Path $repositoryRoot 'backend\public\index.php') -Destination $privatePublicDirectory

    $privateBin = Join-Path $privateBackend 'bin'
    New-Item -ItemType Directory -Path $privateBin | Out-Null
    foreach ($scriptName in @('migrate.php', 'create-admin.php', 'check-storage.php')) {
        Copy-Item -LiteralPath (Join-Path $repositoryRoot ('backend\bin\' + $scriptName)) -Destination $privateBin
    }

    Copy-Item -LiteralPath (Join-Path $repositoryRoot 'database\migrations') -Destination $privateDatabase -Recurse
    Copy-Item -LiteralPath (Join-Path $repositoryRoot 'backend\.env.neubox.example') -Destination (Join-Path $privateBackend '.env.neubox.example')

    foreach ($documentName in @('DEPLOYMENT.md', 'BACKUP.md', 'SECURITY.md', 'README.md')) {
        Copy-Item -LiteralPath (Join-Path $repositoryRoot $documentName) -Destination (Join-Path $stageDirectory $documentName)
    }

    $apiDirectory = Join-Path $publicDirectory 'api'
    New-Item -ItemType Directory -Path $apiDirectory | Out-Null

    @'
Options -Indexes
RewriteEngine On
RewriteRule ^api(?:/|$) - [L]
RewriteCond %{REQUEST_FILENAME} -f [OR]
RewriteCond %{REQUEST_FILENAME} -d
RewriteRule ^ - [L]
RewriteRule ^ index.html [QSA,L]
'@ | Set-Content -LiteralPath (Join-Path $publicDirectory '.htaccess') -Encoding ASCII

    @'
Options -Indexes
RewriteEngine On
RewriteCond %{REQUEST_FILENAME} -f [OR]
RewriteCond %{REQUEST_FILENAME} -d
RewriteRule ^ - [L]
RewriteRule ^ index.php [QSA,L]
'@ | Set-Content -LiteralPath (Join-Path $apiDirectory '.htaccess') -Encoding ASCII

    @'
<?php

declare(strict_types=1);

$entryPoint = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR
    . 'private_app' . DIRECTORY_SEPARATOR
    . 'backend' . DIRECTORY_SEPARATOR
    . 'public' . DIRECTORY_SEPARATOR
    . 'index.php';

if (!is_file($entryPoint)) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"error":"API temporarily unavailable"}';
    exit;
}

require $entryPoint;
'@ | Set-Content -LiteralPath (Join-Path $apiDirectory 'index.php') -Encoding ASCII

    $manifest = Get-ChildItem -LiteralPath $stageDirectory -File -Recurse |
        ForEach-Object { $_.FullName.Substring($stageDirectory.Length + 1).Replace('\', '/') } |
        Sort-Object
    Set-Content -LiteralPath (Join-Path $stageDirectory 'PACKAGE-MANIFEST.txt') -Value (@($manifest) + 'PACKAGE-MANIFEST.txt') -Encoding UTF8

    $forbiddenNames = @(
        '^backend/\.env$',
        '(^|/)\.env($|/)',
        '(^|/)storage(/|$)',
        '(^|/)node_modules(/|$)',
        '(^|/)(Copia de Expediente de monaguillos\.xlsx|.*\.(sql\.gz|dump|bak|backup|tar\.gz))$',
        '(^|/)dist-ssr(/|$)'
    )
    $stagedFiles = Get-ChildItem -LiteralPath $stageDirectory -File -Recurse |
        ForEach-Object { $_.FullName.Substring($stageDirectory.Length + 1).Replace('\', '/') }
    foreach ($file in $stagedFiles) {
        foreach ($pattern in $forbiddenNames) {
            if ($file -match $pattern) {
                throw "Forbidden package content detected: $file"
            }
        }
    }

    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zipStream = [System.IO.File]::Open(
        $outputFullPath,
        [System.IO.FileMode]::CreateNew,
        [System.IO.FileAccess]::ReadWrite,
        [System.IO.FileShare]::None
    )
    $archive = New-Object System.IO.Compression.ZipArchive(
        $zipStream,
        [System.IO.Compression.ZipArchiveMode]::Create,
        $false
    )
    try {
        Get-ChildItem -LiteralPath $stageDirectory -File -Recurse |
            Sort-Object FullName |
            ForEach-Object {
                $entryName = $_.FullName.Substring($stageDirectory.Length + 1).Replace('\', '/')
                [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                    $archive,
                    $_.FullName,
                    $entryName,
                    [System.IO.Compression.CompressionLevel]::Optimal
                ) | Out-Null
            }
    } catch {
        $archive.Dispose()
        $zipStream.Dispose()
        Remove-Item -LiteralPath $outputFullPath -Force
        throw
    }

    $archive.Dispose()
    $zipStream.Dispose()

    $archive = [System.IO.Compression.ZipFile]::OpenRead($outputFullPath)
    try {
        $entries = $archive.Entries | ForEach-Object { $_.FullName }
        foreach ($entry in $entries) {
            foreach ($pattern in $forbiddenNames) {
                if ($entry -match $pattern) {
                    throw "Forbidden ZIP entry detected: $entry"
                }
            }
        }
        if (-not ($entries -contains 'public_html/index.html')) {
            throw 'The package does not contain the built frontend entry point.'
        }
        if (-not ($entries -contains 'public_html/api/index.php')) {
            throw 'The package does not contain the public API bridge.'
        }
        if (-not ($entries -contains 'private_app/backend/public/index.php')) {
            throw 'The package does not contain the private API entry point.'
        }
        if (-not ($entries -contains 'private_app/backend/.env.neubox.example')) {
            throw 'The package does not contain the production environment template.'
        }
        if (-not ($entries -contains 'private_app/backend/bin/migrate.php')) {
            throw 'The package does not contain the migration command.'
        }
    } finally {
        $archive.Dispose()
    }

    Write-Output "Package created and verified: $outputFullPath"
    Write-Output "Included files: $($entries.Count)"
} finally {
    if (Test-Path -LiteralPath $stageDirectory) {
        Remove-Item -LiteralPath $stageDirectory -Recurse -Force
    }
}
