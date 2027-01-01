@echo off
chcp 65001 >nul
cd /d %~dp0
if not exist .env (
  copy .env.example .env >nul
  echo Создан файл .env — впиши в него BOT_TOKEN, APP_URL и APP_LINK, затем запусти снова.
  notepad .env
  pause
  exit /b
)
python bot.py
pause
