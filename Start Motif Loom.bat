@echo off
rem Starts the Motif Loom Studio and opens it in your browser.
rem MotifLoom.exe does the same with no Python needed; this file is the fallback.
title Motif Loom
if exist "%~dp0MotifLoom.exe" (
  start "" "%~dp0MotifLoom.exe"
  exit /b
)
cd /d "%~dp0motif-loom"
where python >nul 2>nul
if %errorlevel%==0 (
  python -I serve.py --browser
) else (
  py -3 -I serve.py --browser
)
if errorlevel 1 pause
