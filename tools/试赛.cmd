@echo off
setlocal DisableDelayedExpansion
if "%~1"=="" (
  node "%~dp0qualify.mjs" --help
) else (
  node "%~dp0qualify.mjs" "%~f1"
)
pause
endlocal
