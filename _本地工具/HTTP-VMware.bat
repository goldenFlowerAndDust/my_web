@echo off
chcp 65001 >nul
cd /d "%~dp0.."
py "%~dp0my_server-VMware.py"
pause
