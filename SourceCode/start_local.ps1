<#
.SYNOPSIS
  One-click local loopback launcher for StudyWell v2 (http://127.0.0.1:8000/studywell/).
.PARAMETER Rebuild
  Force rebuilding the Vue frontend even if SourceCode/frontend/dist already exists.
.PARAMETER Port
  Local loopback port (defaults to STUDYWELL_PORT env var or 8000).
#>
param(
    [switch]$Rebuild,
    [int]$Port = 0
)

$ErrorActionPreference = "Stop"

function Invoke-NativeChecked {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$Arguments = @(),
        [string]$FailureMessage = "Command failed"
    )
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $FilePath @Arguments
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevEap
    }
    if ($exitCode -ne 0) {
        Write-Host "[StudyWell] ERROR: $FailureMessage (exit code $exitCode)" -ForegroundColor Red
        exit $exitCode
    }
}

function Test-NativeSuccess {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$Arguments = @()
    )
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $FilePath @Arguments *> $null
        return ($LASTEXITCODE -eq 0)
    } finally {
        $ErrorActionPreference = $prevEap
    }
}

$SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$FrontendDir = Join-Path $SourceDir "frontend"
$FrontendDist = Join-Path $FrontendDir "dist"
$BackendDir = Join-Path $SourceDir "backend"
$VenvDir = Join-Path $BackendDir ".venv"
$VenvPython = Join-Path $VenvDir "Scripts\python.exe"
$RequirementsFile = Join-Path $BackendDir "requirements.txt"

if ($Port -gt 0) {
    $env:STUDYWELL_PORT = "$Port"
} elseif (-not $env:STUDYWELL_PORT) {
    $env:STUDYWELL_PORT = "8000"
}

# 1. Build frontend if dist/ missing or -Rebuild specified
if ($Rebuild -or -not (Test-Path (Join-Path $FrontendDist "index.html"))) {
    Write-Host "[StudyWell] Building frontend..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    try {
        if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
            Invoke-NativeChecked -FilePath "npm" -Arguments @("ci") -FailureMessage "Frontend dependency installation (npm ci) failed"
        }
        Invoke-NativeChecked -FilePath "npm" -Arguments @("run", "build") -FailureMessage "Frontend production build (npm run build) failed"
    } finally {
        Pop-Location
    }
}

# 2. Ensure backend virtual environment and dependencies
if (-not (Test-Path $VenvPython)) {
    Write-Host "[StudyWell] Creating Python virtual environment..." -ForegroundColor Cyan
    Invoke-NativeChecked -FilePath "python" -Arguments @("-m", "venv", $VenvDir) -FailureMessage "Failed to create Python virtual environment"
}

$depsReady = Test-NativeSuccess -FilePath $VenvPython -Arguments @("-c", "import fastapi, uvicorn, jwt, bcrypt")
if (-not $depsReady) {
    Write-Host "[StudyWell] Installing backend requirements..." -ForegroundColor Cyan
    Invoke-NativeChecked -FilePath $VenvPython -Arguments @("-m", "pip", "install", "-r", $RequirementsFile) -FailureMessage "Backend dependency installation (pip install) failed"
}

# 3. Initialize SQLite database idempotently and launch strictly on 127.0.0.1
Push-Location $BackendDir
try {
    Write-Host "[StudyWell] Initializing SQLite database..." -ForegroundColor Cyan
    Invoke-NativeChecked -FilePath $VenvPython -Arguments @("-m", "app.cli", "init-db") -FailureMessage "SQLite database initialization failed"

    Write-Host "[StudyWell] Starting local server at http://127.0.0.1:$($env:STUDYWELL_PORT)/studywell/" -ForegroundColor Green
    Invoke-NativeChecked -FilePath $VenvPython -Arguments @("run.py") -FailureMessage "StudyWell local server exited unexpectedly"
} finally {
    Pop-Location
}
