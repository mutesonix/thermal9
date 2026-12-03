@echo off
REM THERMAL-9 : start the local game server and open it in the browser
cd /d "%~dp0"

REM Already running? (Vite allows only one dev server per project) -> just open it
powershell -NoProfile -Command "try { $r = Invoke-WebRequest http://127.0.0.1:3010 -UseBasicParsing -TimeoutSec 2; exit 0 } catch { exit 1 }"
if %errorlevel%==0 (
  start "" http://localhost:3010
  exit /b 0
)

echo.
echo  THERMAL-9 server starting on port 3010
echo    This PC   : http://localhost:3010
echo    Tailscale : http://takumi-1:3010   (or http://100.84.226.126:3010)
echo  Keep this window open while playing.
echo.

REM Prefer Bun (bun.lock is in the project); fall back to Node/npm if Bun is missing
where bun >nul 2>nul
if %errorlevel%==0 (
  if not exist node_modules call bun install
  start "" http://localhost:3010
  bun --bun x vite --port=3010 --host=0.0.0.0 --strictPort --bypass-lock
  goto :eof
)

if not exist node_modules call npm install --legacy-peer-deps
start "" http://localhost:3010
call npx vite --port=3010 --host=0.0.0.0 --strictPort --bypass-lock
