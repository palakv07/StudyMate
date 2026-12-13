#!/usr/bin/env bash
# macOS / Linux equivalent of start_project.bat
set -euo pipefail
cd "$(dirname "$0")"

[ -f backend/.env ] || { cp backend/.env.example backend/.env; echo "Created backend/.env - edit it, then re-run."; exit 1; }

[ -d backend/venv ] || python3 -m venv backend/venv
# shellcheck disable=SC1091
source backend/venv/bin/activate
pip install -q -r backend/requirements.txt
[ -d frontend/node_modules ] || (cd frontend && npm install)

(cd backend && uvicorn app.main:app --reload --host 127.0.0.1 --port 8000) &
BACK=$!
trap 'kill $BACK 2>/dev/null' EXIT
cd frontend && npm run dev -- --host 127.0.0.1
