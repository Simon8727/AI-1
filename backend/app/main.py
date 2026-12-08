from __future__ import annotations

import asyncio
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import database
from .billing_worker import billing_worker_loop
from .config import PROJECT_ROOT
from .routers import admin, auth, images, instances, nodes, wallet
from .security import ApiError
from .seed import seed_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    database.init_db()
    db = database.SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()

    stop_event = asyncio.Event()
    worker_task = asyncio.create_task(billing_worker_loop(stop_event))
    try:
        yield
    finally:
        stop_event.set()
        try:
            await asyncio.wait_for(worker_task, timeout=2.0)
        except Exception:
            worker_task.cancel()


app = FastAPI(
    title="智算云创AICloud Unified API",
    version="2.0.0",
    description="Web 控制台、管理员后台与 aiyc CLI 共享的统一 /api/v1/* REST & WebSocket 后端",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    req_id = request.headers.get("X-Request-ID") or f"req_{uuid.uuid4().hex[:12]}"
    request.state.request_id = req_id
    response = await call_next(request)
    response.headers["X-Request-ID"] = req_id
    return response


@app.exception_handler(ApiError)
async def api_error_handler(request: Request, exc: ApiError):
    req_id = getattr(request.state, "request_id", f"req_{uuid.uuid4().hex[:12]}")
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "code": exc.code,
            "message": exc.message,
            "request_id": req_id,
            "data": exc.data,
        },
    )


# Register all /api/v1/* routers
app.include_router(admin.router)
app.include_router(auth.router)
app.include_router(nodes.router)
app.include_router(images.router)
app.include_router(instances.router)
app.include_router(wallet.router)

# Serve static frontend (assets/ + index.html) directly from FastAPI on same origin!
assets_dir = PROJECT_ROOT / "assets"
if assets_dir.exists():
    app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")


@app.get("/", include_in_schema=False)
def serve_index():
    return FileResponse(str(PROJECT_ROOT / "index.html"))
