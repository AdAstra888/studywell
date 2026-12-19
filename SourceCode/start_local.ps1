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
            npm ci
            if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }
        }
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
    } finally {
        Pop-Location
    }
}

# 2. Ensure backend virtual environment and dependencies
if (-not (Test-Path $VenvPython)) {
    Write-Host "[StudyWell] Creating Python virtual environment..." -ForegroundColor Cyan
    python -m venv $VenvDir
    if ($LASTEXITCODE -ne 0) { throw "Failed to create Python venv" }
}

& $VenvPython -c "import fastapi, uvicorn, jwt, bcrypt" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "[StudyWell] Installing backend requirements..." -ForegroundColor Cyan
    & $VenvPython -m pip install -r $RequirementsFile
    if ($LASTEXITCODE -ne 0) { throw "pip install failed" }
}

# 3. Initialize SQLite database idempotently
Push-Location $BackendDir
try {
    Write-Host "[StudyWell] Initializing SQLite database..." -ForegroundColor Cyan
    & $VenvPython -m app.cli init-db
    if ($LASTEXITCODE -ne 0) { throw "Database initialization failed" }

    Write-Host "[StudyWell] Starting local server at http://127.0.0.1:$($env:STUDYWELL_PORT)/studywell/" -ForegroundColor Green
    & $VenvPython run.py
} finally {
    Pop-Location
}
