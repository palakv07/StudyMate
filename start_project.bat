@echo off
REM Starts backend (port 8000) and frontend (port 5173) for local development on Windows.
setlocal
cd /d "%~dp0"

if not exist backend\.env (
  echo [!] backend\.env not found. Copying backend\.env.example - edit it and re-run.
  copy backend\.env.example backend\.env >nul
  notepad backend\.env
  exit /b 1
)

if not exist backend\venv (
  echo Creating Python virtual environment...
  python -m venv backend\venv || (echo Python 3.10+ is required & exit /b 1)
)
call backend\venv\Scripts\activate.bat
pip install -q -r backend\requirements.txt || exit /b 1

if not exist frontend\node_modules (
  echo Installing frontend dependencies...
  pushd frontend & call npm install & popd
)

start "StudyMate backend" cmd /k "cd /d %~dp0backend && call venv\Scripts\activate.bat && uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"
start "StudyMate frontend" cmd /k "cd /d %~dp0frontend && npm run dev -- --host 127.0.0.1"

echo.
echo Backend:  http://127.0.0.1:8000/docs
echo Frontend: http://127.0.0.1:5173
