@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title Contrôle facturation santé : raccourci

rem ---------------------------------------------------------------------------
rem  Crée sur le Bureau le raccourci « Contrôle facturation santé »
rem  (lance start.bat avec l'icône du logiciel). À refaire si le dossier est déplacé.
rem ---------------------------------------------------------------------------

if not exist "runtime\node.exe" (
  echo.
  echo   Le moteur du logiciel est introuvable : runtime\node.exe
  echo   Décompressez à nouveau le fichier zip en entier, puis relancez ce fichier.
  echo.
  pause
  exit /b 1
)

echo.
"runtime\node.exe" "app\launch.mjs" --raccourci
echo.
pause
endlocal
exit /b 0
