@echo off
REM Builds the playable website into D:\THERMAL\dist (about 35 MB) for Cloudflare Pages.
REM Then either:
REM   A) Cloudflare dashboard > Workers ^& Pages > Create > Pages > Upload assets > drag the "dist" folder
REM   B) bunx wrangler login   (once)   then   bunx wrangler pages deploy dist --project-name thermal9
cd /d D:\THERMAL
set VITE_CONFIG_NATIVE_IGNORE_WARNING=true
bun --bun x vite build
echo.
echo Done. Upload the folder D:\THERMAL\dist
pause
