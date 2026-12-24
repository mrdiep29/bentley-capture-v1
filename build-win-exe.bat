@echo off
cd /d "%~dp0"

echo === [1/2] Dang cai dat thu vien Node.js cho Bentley Capture V1 ===
call npm install
if errorlevel 1 pause & exit /b 1

echo === [2/2] Dang dong goi file .exe (Windows x64) ===
call npm run build:win
if errorlevel 1 pause & exit /b 1

echo === HOAN TAT! File .exe nam trong thu muc dist\ ===
explorer dist
pause
