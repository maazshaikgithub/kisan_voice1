@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================
echo   Kisan Voice - Windows Launcher
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed on this computer.
  echo Please install Node.js 18 LTS or newer from https://nodejs.org/
  echo After installing, double-click this file again.
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%v in ('node -v') do set NODE_MAJOR=%%v
set NODE_MAJOR=%NODE_MAJOR:v=%
if %NODE_MAJOR% LSS 18 (
  echo [ERROR] Node.js 18 or newer is required. Current version:
  node -v
  echo Please update Node.js from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies ^(first run only^)...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo Starting Kisan Voice ^(Backend + Frontend^)...
echo Opening http://localhost:5173 in your browser shortly...
start /b cmd /c "timeout /t 4 /nobreak >nul && start http://localhost:5173"
call npm run dev

if errorlevel 1 (
  echo.
  echo [ERROR] Kisan Voice exited unexpectedly.
  pause
)
