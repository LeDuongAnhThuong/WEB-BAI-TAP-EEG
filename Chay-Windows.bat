@echo off
cd /d "%~dp0"
set "PY="
py -3 --version >nul 2>&1 && set "PY=py -3"
if not defined PY python --version >nul 2>&1 && set "PY=python"
if not defined PY (
  echo Chua co Python. Hay cai tu https://www.python.org/downloads/
  echo Khi cai, nho danh dau o "Add python.exe to PATH", roi mo lai file nay.
  pause
  exit /b 1
)
echo Kich thich song nao dang chay tai http://localhost:8090
echo Giu cua so nay mo trong luc dung. Dong cua so de tat.
start "" http://localhost:8090
%PY% -m http.server 8090 --bind 127.0.0.1
pause
