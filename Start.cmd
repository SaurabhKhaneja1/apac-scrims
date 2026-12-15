@echo off
setlocal
cd /d "%~dp0"
title APAC Scrims - Local server
set "SCRIM_PORT=3867"
set "SCRIM_DB=apac.sqlite"
set "runtime=C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1210-742-0_26.1210.742.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe"
if exist "%runtime%" goto ready
set "runtime=node.exe"
:ready
"%runtime%" -e "require('node:sqlite')" 2>nul
if errorlevel 1 (
  echo This server needs Node.js 24. Install it from https://nodejs.org and try again.
  pause
  exit /b 1
)
echo Keep this window open while using APAC Scrims. Press Ctrl+C to stop.
"%runtime%" launch.js
if errorlevel 1 pause
