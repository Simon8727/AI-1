@echo off
setlocal DisableDelayedExpansion

set "homepage=%~dp0index.html"
if not exist "%homepage%" (
    echo [Error] index.html was not found next to this launcher.
    echo Extract the entire website package and try again.
    pause
    exit /b 1
)

start "" "%homepage%"
if errorlevel 1 (
    echo [Error] Windows could not open index.html.
    pause
    exit /b 1
)

exit /b 0
