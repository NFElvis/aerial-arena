@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "NODE=node"
if exist "runtime\node.exe" set "NODE=%~dp0runtime\node.exe"
if not exist pair.json (
 echo 请把本期正式配对文件 pair.json 放在这个目录，再启动。
 pause
 exit /b 1
)
echo 这是正式教练入口，将在本机调用 Claude Code 的 Opus 并使用你的额度。
choice /C YN /N /M "同意本期授课按 Y，退出按 N  "
if errorlevel 2 exit /b 0
"%NODE%" coach.mjs pair.json --live
pause
