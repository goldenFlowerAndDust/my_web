@echo off
chcp 65001 >nul
cd /d "%~dp0.."
node "%~dp0tools\build.mjs"
echo.
echo Done. Press any key to close.
pause
