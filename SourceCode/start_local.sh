#!/usr/bin/env bash
set -euo pipefail

REBUILD=0
for arg in "$@"; do
  case "$arg" in
    --rebuild|-Rebuild)
      REBUILD=1
      ;;
  esac
done

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="${SOURCE_DIR}/frontend"
FRONTEND_DIST="${FRONTEND_DIR}/dist"
BACKEND_DIR="${SOURCE_DIR}/backend"
VENV_DIR="${BACKEND_DIR}/.venv"
VENV_PYTHON="${VENV_DIR}/bin/python"
REQUIREMENTS_FILE="${BACKEND_DIR}/requirements.txt"

export STUDYWELL_PORT="${STUDYWELL_PORT:-8000}"

# 1. Build frontend if dist/ missing or --rebuild specified
if [ "$REBUILD" -eq 1 ] || [ ! -f "${FRONTEND_DIST}/index.html" ]; then
  echo "[StudyWell] Building frontend..."
  (
    cd "$FRONTEND_DIR"
    if [ ! -d "node_modules" ]; then
      npm ci
    fi
    npm run build
  )
fi

# 2. Ensure backend virtual environment and dependencies
if [ ! -x "$VENV_PYTHON" ]; then
  echo "[StudyWell] Creating Python virtual environment..."
  python3 -m venv "$VENV_DIR"
fi

if ! "$VENV_PYTHON" -c "import fastapi, uvicorn, jwt, bcrypt" >/dev/null 2>&1; then
  echo "[StudyWell] Installing backend requirements..."
  "$VENV_PYTHON" -m pip install -r "$REQUIREMENTS_FILE"
fi

# 3. Initialize SQLite database idempotently and launch strictly on 127.0.0.1
cd "$BACKEND_DIR"
echo "[StudyWell] Initializing SQLite database..."
"$VENV_PYTHON" -m app.cli init-db

echo "[StudyWell] Starting local server at http://127.0.0.1:${STUDYWELL_PORT}/studywell/"
exec "$VENV_PYTHON" run.py
