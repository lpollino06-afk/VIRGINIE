@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title Contrôle facturation santé - arrêt

rem Arrête proprement le serveur local (mêmes réglages que start.bat si vous les avez modifiés).
rem set "CFS_DATA_DIR=D:\ControleFacturation"

if not exist "runtime\node.exe" (
  echo   Le moteur du logiciel est introuvable : runtime\node.exe
  pause
  exit /b 1
)

"runtime\node.exe" "app\launch.mjs" --stop
ping -n 3 127.0.0.1 >nul
endlocal
exit /b 0
