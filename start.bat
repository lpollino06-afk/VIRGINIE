@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title Contrôle facturation santé

rem ---------------------------------------------------------------------------
rem  Contrôle facturation santé : lancement (double-clic).
rem  Démarre le serveur local si besoin, puis ouvre le navigateur.
rem  Un second double-clic rouvre simplement le navigateur.
rem
rem  Réglages facultatifs (retirez « rem » au début de la ligne pour les activer) :
rem    Dossier des données (par défaut %LOCALAPPDATA%\ControleFacturation) :
rem set "CFS_DATA_DIR=D:\ControleFacturation"
rem    Port HTTP (par défaut 5178 ; les 10 suivants sont essayés s'il est occupé) :
rem set "CFS_PORT=5178"
rem ---------------------------------------------------------------------------

if not exist "runtime\node.exe" (
  echo.
  echo   Le moteur du logiciel est introuvable : runtime\node.exe
  echo.
  echo   Le dossier semble incomplet. Décompressez à nouveau le fichier zip
  echo   en entier ^(clic droit, « Extraire tout »^), puis relancez start.bat.
  echo.
  pause
  exit /b 1
)

if not exist "app\launch.mjs" (
  echo.
  echo   Fichier introuvable : app\launch.mjs
  echo   Le dossier semble incomplet. Décompressez à nouveau le fichier zip en entier.
  echo.
  pause
  exit /b 1
)

echo.
echo   Contrôle facturation santé
echo.
"runtime\node.exe" "app\launch.mjs"
if errorlevel 1 (
  echo.
  pause
  exit /b 1
)
endlocal
exit /b 0
