@echo off
setlocal

title LexiFlow v2 Launcher
set "ROOT=%~dp0"

echo ==========================================
echo        LexiFlow v2 One-Click Launcher
echo ==========================================
echo ROOT: %ROOT%
echo.

if not exist "%ROOT%backend\app\main.py" goto MISSING_BACKEND
if not exist "%ROOT%frontend\package.json" goto MISSING_FRONTEND

set "VENV_REL="
if exist "%ROOT%backend\venv\Scripts\activate.bat" set "VENV_REL=venv\Scripts\activate.bat"
if "%VENV_REL%"=="" if exist "%ROOT%backend\.venv\Scripts\activate.bat" set "VENV_REL=.venv\Scripts\activate.bat"
if "%VENV_REL%"=="" goto MISSING_VENV

echo [1/4] Starting Backend Server...
start "LexiFlow Backend" /d "%ROOT%backend" cmd /k "call %VENV_REL% && python -m uvicorn app.main:app --reload"
echo Backend startup command sent.
echo.

echo [2/4] Starting Frontend Server...
start "LexiFlow Frontend" /d "%ROOT%frontend" cmd /k "npm run dev"
echo Frontend startup command sent.
echo.

echo [3/4] Checking Backend and Database...
set "BACKEND_READY=0"
for /L %%i in (1,1,45) do (
    powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/health/db' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
    if not errorlevel 1 (
        set "BACKEND_READY=1"
        goto BACKEND_OK
    )
    ping -n 2 127.0.0.1 >nul
)

:BACKEND_OK
if "%BACKEND_READY%"=="0" (
    echo.
    echo ERROR: Backend or database failed to respond.
    echo Check the "LexiFlow Backend" window for errors.
    echo Verify PostgreSQL is running and backend\.env is configured.
    pause
    exit /b 1
)
echo Backend and database are responding.
echo.

echo [4/4] Checking Frontend...
set "FRONTEND_READY=0"
for /L %%i in (1,1,45) do (
    powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:5173/' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
    if not errorlevel 1 (
        set "FRONTEND_READY=1"
        goto FRONTEND_OK
    )
    ping -n 2 127.0.0.1 >nul
)

:FRONTEND_OK
if "%FRONTEND_READY%"=="0" (
    echo.
    echo ERROR: Frontend failed to respond.
    echo Check the "LexiFlow Frontend" window for errors.
    pause
    exit /b 1
)
echo Frontend is responding.
echo.

echo ==========================================
echo      LexiFlow v2 Started Successfully!
echo ==========================================
echo.
echo Frontend: http://localhost:5173/
echo Backend:  http://127.0.0.1:8000
echo API Docs: http://127.0.0.1:8000/docs
echo.
start "" "http://localhost:5173/"
pause
exit /b 0

:MISSING_BACKEND
echo ERROR: backend\app\main.py not found under:
echo   %ROOT%
pause
exit /b 1

:MISSING_FRONTEND
echo ERROR: frontend\package.json not found under:
echo   %ROOT%
pause
exit /b 1

:MISSING_VENV
echo ERROR: Python virtual environment not found.
echo Checked backend\venv\Scripts\activate.bat and backend\.venv\Scripts\activate.bat
pause
exit /b 1