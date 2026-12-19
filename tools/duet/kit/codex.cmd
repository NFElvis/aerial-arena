@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0.." || exit /b 1
set "CODEX_HOME=%CD%\进阶\CodexProfile"
set "NODE_OPTIONS="
set "NODE_PATH="
set "CX="
for /f "delims=" %%F in ('where.exe codex.exe 2^>nul') do if not defined CX set "CX=%%F"
if not defined CX for /f "delims=" %%F in ('powershell.exe -NoProfile -Command "Get-AppxPackage -Name OpenAI.Codex | ForEach-Object { Join-Path $_.InstallLocation 'app\resources\codex.exe' }"') do if not defined CX set "CX=%%F"
if not defined CX (
  echo 没有找到支持 Windows 隔离的 Codex CLI。请用任意支持限制工作区的编程工具打开本席 Work，勿改用完全访问。
  goto :failed
)
if not exist "Work\node.exe" (
  echo 请先启动本席裁判。
  goto :failed
)
echo 正在检查本席文件边界。自检失败不会启动会话。
"%CX%" -c windows.sandbox=mxc sandbox --include-managed-config --permission-profile air-seat -C "%CD%\Work" -- "%CD%\Work\node.exe" preflight.cjs
if errorlevel 1 goto :failed
if /i "%~1"=="--check" goto :done
echo 已通过。将在本席独立配置中打开 Codex，由你选择模型和登录。
"%CX%" --no-daemon -c windows.sandbox=mxc -c web_search=disabled -P air-seat -a never -C "%CD%\Work"
if errorlevel 1 goto :failed
:done
popd
exit /b 0

:failed
echo 未进入隔离会话。如需重试，请先检查系统支持和 Codex 版本。不要切到完全访问。
if /i not "%~1"=="--check" pause
popd
exit /b 1
