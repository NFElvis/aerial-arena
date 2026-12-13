@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "PORT=4179"
where.exe node.exe >nul 2>&1
if errorlevel 1 (
    if exist "dist\index.html" (
        if /i not "%~1"=="--no-browser" start "" "%~dp0dist\index.html"
        popd
        exit /b 0
    )
    echo 首次运行需要先安装 Node.js 24 和 npm。安装后请重新打开此文件。
    goto :failed
)
if not exist "dist\index.html" (
    where.exe npm.cmd >nul 2>&1
    if errorlevel 1 (
        echo 未找到 npm.cmd。请检查 Node.js 安装和 PATH。
        goto :failed
    )
    if not exist "node_modules\" (
        echo 首次运行需要联网安装项目依赖，完成后将生成离线网页。
        call npm.cmd ci
        if errorlevel 1 goto :failed
    )
    call npm.cmd run build
    if errorlevel 1 goto :failed
)
node.exe tools\launch.mjs
if errorlevel 1 (
    echo 也可以双击 dist\index.html 离线游玩。
    goto :failed
)
if /i not "%~1"=="--no-browser" start "" "http://127.0.0.1:4179/"
popd
exit /b 0

:failed
popd
if /i not "%~1"=="--no-browser" pause
exit /b 1
