@echo off
title QuickCheck Attendance Web App
echo Starting QuickCheck Web Server...
powershell -ExecutionPolicy Bypass -File "%~dp0server.ps1"
pause
