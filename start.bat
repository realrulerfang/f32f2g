@echo off
cd /d "%~dp0"
if not exist .env (
  copy .env.example .env >nul
  echo Created .env. Open it and add your model API key, then run start.bat again.
  notepad .env
  pause
  exit /b
)
node server.mjs
pause
