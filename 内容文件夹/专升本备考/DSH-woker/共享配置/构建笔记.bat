@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo ==========================================
echo   专升本笔记站 - 重新构建
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [错误] 没有找到 Node.js，请先安装 Node 后重试。
    echo.
    pause
    exit /b 1
)

node "%~dp0tools\build.mjs"
set CODE=%errorlevel%

echo.
if %CODE%==0 (
    echo [完成] 打开 DSH-woker\html\index.html 查看目录页。
) else (
    echo [失败] 错误码 %CODE%，把上面的输出发给 AI。
)
echo.
pause
exit /b %CODE%
