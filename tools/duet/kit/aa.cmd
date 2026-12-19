@echo off
setlocal
set "NODE_PATH="
set "NODE_OPTIONS="
if not exist "%~dp0node.exe" (
  echo Run the referee launcher in the parent directory first.
  exit /b 1
)
"%~dp0node.exe" "%~dp0arena.cjs" %*
exit /b %errorlevel%
