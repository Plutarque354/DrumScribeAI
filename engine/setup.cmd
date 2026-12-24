@echo off
if exist .venv\Scripts\python.exe goto install
py -3.12 -m venv .venv || py -3.11 -m venv .venv || (echo Install Python 3.12 x64 with the py launcher and retry. & exit /b 1)
:install
if exist .venv\ready-v1 exit /b 0
.venv\Scripts\python.exe -m pip install -r engine\requirements.txt || exit /b 1
echo ready >.venv\ready-v1
