@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "NODE_OPTIONS="
set "NODE_PATH="
node -e "process.exit(process.platform==='win32'&&process.arch==='x64'&&process.versions.node.startsWith('24.')?0:1)" >nul 2>&1
if errorlevel 1 (
  echo 请先安装 Windows x64 版 Node.js 24.22.2，然后重新双击本文件。
  goto failed
)
if not exist "node_modules\esbuild\package.json" (
  echo 第一次使用会联网安装项目依赖。
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 goto failed
)
echo 演练只运行四个本地脚本，使用独立测试目录，不调用模型或启动正式比赛。
node tests\director\rehearse.mjs
if errorlevel 1 goto failed
echo 演练完成。调度台和复盘在 versions\director\demo 目录。
if /i "%~1"=="--no-open" goto done
start "" "%~dp0versions\director\demo\index.html"
:done
popd
if /i not "%~1"=="--no-open" pause
exit /b 0
:failed
echo 演练未完成，请查看上方错误。
popd
if /i not "%~1"=="--no-open" pause
exit /b 1
