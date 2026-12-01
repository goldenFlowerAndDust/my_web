@echo off
chcp 65001 >nul
setlocal
set "TOOL_DIR=D:\GitHub\my_web\内容文件夹\AI答疑\英语答疑\engine\词素工具"
set "PAGE_URL=http://127.0.0.1:8767/鱼生词器.html"

cd /d "%TOOL_DIR%"
if errorlevel 1 (
  echo 找不到词素工具目录：%TOOL_DIR%
  pause
  exit /b 1
)

echo 正在启动鱼的本地生词器服务...
start "鱼本地生词服务" /min python server.py
timeout /t 2 /nobreak >nul
start "" "%PAGE_URL%"
exit /b 0
