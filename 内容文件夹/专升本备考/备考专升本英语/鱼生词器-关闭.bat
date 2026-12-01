@echo off
chcp 65001 >nul
setlocal
echo 正在关闭鱼的本地词素服务 8767...
powershell -NoProfile -Command "$c=Get-NetTCPConnection -LocalPort 8767 -State Listen -ErrorAction SilentlyContinue; if($c){$c|ForEach-Object{Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue}; '已关闭'}else{'8767 没有在运行'}"
timeout /t 2 /nobreak >nul
exit /b 0
