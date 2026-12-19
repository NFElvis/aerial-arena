@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "NODE_OPTIONS="
set "NODE_PATH="
"Judge\node.exe" "Judge\station.cjs"
if errorlevel 1 pause
popd
