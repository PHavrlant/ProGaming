@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 or newer first. & pause & exit /b 1)
if not exist node_modules (
  call npm ci
  if errorlevel 1 (pause & exit /b 1)
)
echo Open http://localhost:3000 in your browser.
call npm start
pause
