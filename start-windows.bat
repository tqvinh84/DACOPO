@echo off
chcp 65001 >nul
title DACOPO - Phan mem quan ly phong tro
cd /d "%~dp0"
set PORT=3000
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  [!] May tinh chua cai Node.js.
  echo      Vui long tai va cai dat ban LTS tai: https://nodejs.org
  echo      Sau khi cai xong, khoi dong lai may roi mo lai tep nay.
  echo.
  start https://nodejs.org
  pause
  exit /b
)
start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%/admin"
node --no-warnings server\server.js
echo.
echo  DACOPO da dung. Nhan phim bat ky de dong cua so.
pause >nul
