@echo off
chcp 936 >nul
setlocal
title 智算云创AICloud 启动器
set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"

rem ---- 1) 定位 Python ----
set "PY="
where python >nul 2>&1
if not errorlevel 1 set "PY=python"
if not defined PY (
    where py >nul 2>&1
    if not errorlevel 1 set "PY=py -3"
)
if not defined PY (
    echo [提示] 未检测到 Python，改为离线演示模式打开 index.html
    start "" "%ROOT%index.html"
    pause
    exit /b 1
)

rem ---- 2) 端口 8000 是否已在运行 ----
netstat -ano | findstr ":8000" | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 (
    echo [提示] 端口 8000 已在运行，直接打开页面
    start "" "http://127.0.0.1:8000/"
    exit /b 0
)

echo ==========================================================
echo   智算云创AICloud . 自助 GPU 云算力控制台
echo   控制台地址 : http://127.0.0.1:8000/
echo   API 文档   : http://127.0.0.1:8000/docs
echo ==========================================================

rem ---- 3) 进入后端目录并启动 ----
cd /d "%BACKEND%"
if errorlevel 1 (
    echo [错误] 找不到 backend 目录：%BACKEND%
    pause
    exit /b 1
)

start "AIYC FastAPI Backend" cmd /k "%PY% -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

rem ---- 4) 等待服务就绪（最多约 30 秒）----
set "READY="
for /l %%i in (1,1,30) do (
    if not defined READY (
        curl -s -o nul -m 2 http://127.0.0.1:8000/api/v1/health
        if not errorlevel 1 set "READY=1"
    )
    if not defined READY ping -n 2 127.0.0.1 >nul
)

if defined READY (
    echo [完成] 服务已就绪，正在打开浏览器...
    start "" "http://127.0.0.1:8000/"
) else (
    echo [警告] 30 秒内未就绪，请查看后端窗口中的报错信息。
    pause
)
exit /b 0