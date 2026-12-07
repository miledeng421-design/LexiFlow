
@echo off
setlocal

title LexiFlow Launcher

set "ROOT=%~dp0"

echo ==========================================
echo          LexiFlow One-Click Launcher
echo ==========================================
echo.

REM Check required files
if not exist "%ROOT%backend\venv\Scripts\activate.bat" (
    echo ERROR: Backend virtual environment not found.
    echo Please check the backend venv folder.
    pause
    exit /b 1
)

if not exist "%ROOT%frontend\package.json" (
    echo ERROR: Frontend package.json not found.
    pause
    exit /b 1
)

echo [1/4] Starting Backend Server...

start "LexiFlow Backend" cmd /k "cd /d ""%ROOT%backend"" && call ""%ROOT%backend\venv\Scripts\activate.bat"" && python -m uvicorn app.main:app --reload"

echo Backend startup command sent.
echo.

echo [2/4] Starting Frontend Server...

start "LexiFlow Frontend" cmd /k "cd /d ""%ROOT%frontend"" && npm run dev"

echo Frontend startup command sent.
echo.

echo [3/4] Checking Backend and Database...

set "BACKEND_READY=0"

for /L %%i in (1,1,45) do (
    powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/vocabulary/' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1

    if not errorlevel 1 (
        set "BACKEND_READY=1"
        goto BACKEND_OK
    )

    timeout /t 1 /nobreak >nul
)

:BACKEND_OK

if "%BACKEND_READY%"=="0" (
    echo.
    echo ERROR: Backend or database failed to respond.
    echo Check the LexiFlow Backend window.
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

    timeout /t 1 /nobreak >nul
)

:FRONTEND_OK

if "%FRONTEND_READY%"=="0" (
    echo.
    echo ERROR: Frontend failed to respond.
    echo Check the LexiFlow Frontend window.
    pause
    exit /b 1
)

echo Frontend is responding.
echo.

echo ==========================================
echo       LexiFlow Started Successfully!
echo ==========================================
echo.
echo Frontend: http://localhost:5173/
echo Backend:  http://127.0.0.1:8000
echo.
echo Opening browser...

start "" "http://localhost:5173/"

echo.
echo You can close this launcher window.
echo Keep both server windows running.
echo.
pause
