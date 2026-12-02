@echo off
title Big Buds - Servidor do time
cd /d "%~dp0"
:inicio
python -u bigbuds.py --servidor
if errorlevel 42 if not errorlevel 43 (
  echo Atualizado! Reiniciando o servidor...
  timeout /t 2 /nobreak >nul
  goto inicio
)
echo.
echo O servidor parou. Confira se o Python 3 esta instalado e se a porta 8765 esta livre.
pause
