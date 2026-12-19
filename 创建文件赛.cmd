@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "NODE_OPTIONS="
set "NODE_PATH="
node -e "process.exit(process.platform==='win32'&&process.arch==='x64'&&process.versions.node.startsWith('24.')?0:1)" >nul 2>&1
if errorlevel 1 (
  echo 请先安装 Windows x64 的 Node.js 24.22.2，然后重新双击本文件。
  goto done
)
if not exist "node_modules\esbuild\package.json" (
  echo 首次使用需要安装项目依赖，请保持联网。
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 goto done
)
if not exist "dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 goto done
)
node tools\duet\new-cup.mjs
:done
popd
pause
