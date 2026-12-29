@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "NODE=node"
if exist "runtime\node.exe" set "NODE=%~dp0runtime\node.exe"
if not exist pair.json (
 echo 请把主持人本次给你的配对文件 pair.json 放在这个目录，再启动。
 pause
 exit /b 1
)
"%NODE%" coach.mjs pair.json --offline
pause
