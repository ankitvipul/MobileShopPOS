@echo off
title MobileShop POS - Start Application
echo ========================================================
echo   Starting MobileShop POS Desktop Application (Offline)
echo ========================================================
echo.
cd /d "%~dp0"

if not exist "node_modules\" (
    echo [INFO] First-time setup detected. Installing dependencies...
    call npm install
)

echo [INFO] Starting POS application...
call npm run dev
