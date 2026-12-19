@echo off
setlocal
title Tarantula - Upload Release
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Upload-Tarantula.ps1" %*
set "upload_exit=%ERRORLEVEL%"
echo(
if not "%upload_exit%"=="0" echo Upload did not finish. See the message above.
pause
exit /b %upload_exit%
