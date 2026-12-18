@echo off
setlocal
cd /d "%~dp0"
set OPENBLAS_NUM_THREADS=1
set OMP_NUM_THREADS=1
if exist ".venv\Scripts\python.exe" goto install
py -3.12 -m venv .venv
if errorlevel 1 goto needpython
:install
if exist "frontend\dist\index.html" goto run
echo Building the interface. Node.js 24 is required for a source checkout.
pushd frontend
call npm ci
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
popd
:run
.venv\Scripts\python.exe -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
.venv\Scripts\python.exe launch.py
if errorlevel 1 goto failed
exit /b 0
:needpython
echo Install Python 3.12 with the Python launcher for Windows, then try again.
:failed
echo Setup did not finish. See the messages above and README.md.
pause
exit /b 1
