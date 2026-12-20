@echo off
title JARVIS CORE INTERFACE
cd /d "%~dp0"
echo ====================================================
echo             STARTING J.A.R.V.I.S.
echo ====================================================
echo.
start http://localhost:3030
npm start
pause
