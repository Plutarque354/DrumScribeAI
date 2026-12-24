@echo off
cd /d "%~dp0"
call engine\setup.cmd || goto failed
.venv\Scripts\python.exe -m pip install torch==2.5.1 torchaudio==2.5.1 --index-url https://download.pytorch.org/whl/cpu || goto failed
.venv\Scripts\python.exe -m pip install -r engine\separation.txt || goto failed
echo Ready. Restart Start-Engine.cmd and enable separation on import.
pause
exit /b 0
:failed
echo Installation failed. Check your Internet connection and Python 3.12 x64.
pause
exit /b 1
