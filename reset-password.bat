@echo off
chcp 65001 >nul
cd /d "%~dp0"
node --no-warnings server\reset-password.js
pause
