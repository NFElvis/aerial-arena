@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>&1
if errorlevel 1 (
    echo 请先安装 Node.js 24。
    goto :failed
)
if not exist "node_modules\" (
    call npm.cmd ci
    if errorlevel 1 goto :failed
)
if not exist "dist\index.html" (
    call npm.cmd run build
    if errorlevel 1 goto :failed
)
node.exe tools\invite.mjs host cup01
if errorlevel 1 goto :failed
popd
exit /b 0
:failed
popd
pause
exit /b 1
