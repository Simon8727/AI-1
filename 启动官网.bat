@echo off
chcp 65001 >nul
setlocal DisableDelayedExpansion

set "root=%~dp0"
set "backend=%root%backend"

where python >nul 2>&1
if errorlevel 1 (
    echo [提示] 未检测到 Python，将直接以离线演示模式打开 index.html...
    start "" "%root%index.html"
    exit /b 0
)

echo ========================================================
echo   智算云创AICloud · 阶段 2 统一后端与自助算力控制台
echo   API 文档: http://127.0.0.1:8000/docs
echo   控制台地址: http://127.0.0.1:8000/
echo ========================================================

start "AIYC FastAPI Backend" /D "%backend%" cmd /k python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8000/"

exit /b 0
