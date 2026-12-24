@echo off
cd /d "%~dp0"
call engine\setup.cmd || goto failed
if exist dist\index.html goto launch
call npm ci || goto failed
call npm run build || goto failed
:launch
.venv\Scripts\python.exe engine\app.py --open
if errorlevel 1 goto failed
exit /b 0
:failed
echo Setup failed. Check the messages above and see README.md.
pause
exit /b 1
