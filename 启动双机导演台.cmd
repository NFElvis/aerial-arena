@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0" || exit /b 1
if not exist "node_modules\esbuild\package.json" (
  echo 请先在仓库根目录执行 npm ci 安装依赖，详见 docs\ep02\HANDOFF.md。
  pause
  exit /b 1
)
node tools/director/link-control.mjs
if errorlevel 1 (
  pause
  exit /b 1
)
pause
endlocal
