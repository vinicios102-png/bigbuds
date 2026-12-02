@echo off
cd /d "%~dp0"
where pythonw >nul 2>nul
if %errorlevel%==0 (
  start "" pythonw "%~dp0bigbuds.py"
) else (
  where python >nul 2>nul
  if %errorlevel%==0 (
    start "" python "%~dp0bigbuds.py"
  ) else (
    echo Python nao encontrado. Instale em https://www.python.org/downloads/ marcando "Add python.exe to PATH".
    pause
  )
)
