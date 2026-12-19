@echo off
setlocal
pushd "%~dp0" || exit /b 1
node scripts\publish.cjs
set "result=%ERRORLEVEL%"
popd
pause
exit /b %result%
