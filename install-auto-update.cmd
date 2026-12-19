@echo off
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 20 or newer: https://nodejs.org/
  pause
  exit /b 1
)
echo This creates a task for the current user, checking every 6 hours.
echo Updates are skipped while Chrome or Edge is running.
choice /c YN /m "Install automatic folder updates?"
if errorlevel 2 exit /b 0
node "%~dp0updater\update.cjs" --install-task
pause
