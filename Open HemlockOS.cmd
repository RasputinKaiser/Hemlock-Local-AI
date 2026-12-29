@echo off
setlocal
cd /d "%~dp0dream-chat" || exit /b 2
set "ELECTRON_RUN_AS_NODE="
if not exist "node_modules\.bin\electron.cmd" (
  echo Run npm ci in the dream-chat folder first. See docs\hemlockos.md.
  pause
  exit /b 2
)
if /i "%~1"=="--check" goto check
call npm.cmd run os
if errorlevel 1 goto failed
exit /b 0
:check
call npm.cmd run build:os || exit /b 2
call npm.cmd run smoke:os
exit /b %errorlevel%
:failed
echo HemlockOS did not launch. Check the error above and run npm run doctor:os.
pause
exit /b 1
