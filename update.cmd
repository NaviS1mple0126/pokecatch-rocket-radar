@echo off
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 20 or newer: https://nodejs.org/
  pause
  exit /b 1
)
node "%~dp0updater\update.cjs" --apply
pause
