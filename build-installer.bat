@echo off
title MobileShop POS - Build Windows Installer (.exe)
echo ========================================================
echo   Building MobileShop POS Standalone Windows Installer
echo ========================================================
echo.
cd /d "%~dp0"

echo [1/4] Checking Node.js installation...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not in PATH!
    echo Please install Node.js from https://nodejs.org
    pause
    exit /b 1
)

echo [2/4] Ensuring prebuilt SQLite binary is in place...
if exist "prebuilt\build\Release\better_sqlite3.node" (
    if not exist "node_modules\better-sqlite3\build\Release\" mkdir "node_modules\better-sqlite3\build\Release"
    copy /y "prebuilt\build\Release\better_sqlite3.node" "node_modules\better-sqlite3\build\Release\better_sqlite3.node" >nul
)

echo [3/4] Building React frontend (production bundle)...
call npm.cmd run build
if %errorlevel% neq 0 (
    echo [ERROR] React build failed!
    pause
    exit /b 1
)

echo [4/4] Building standalone Windows NSIS installer (.exe)...
call npx.cmd electron-builder --win nsis -c.npmRebuild=false
if %errorlevel% neq 0 (
    echo [ERROR] Electron packaging failed!
    pause
    exit /b 1
)

echo.
echo ========================================================
echo   Build Complete!
echo   Installer created in: %~dp0dist\
echo ========================================================
echo.
pause
