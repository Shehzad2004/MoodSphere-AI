"""MoodSphere AI — FastAPI application entry point.

Run (from the backend/ folder):
    uvicorn app.main:app --reload --port 8000
API docs: http://localhost:8000/docs
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.database import init_db
from app.routes import auth, emotion
from app.routes.misc import assistant_router, dashboard_router, health_router, recommendations_router

logging.basicConfig(level=logging.INFO, format="%(levelname)s  %(name)s  %(message)s")
log = logging.getLogger("moodsphere")
settings = get_settings()

if settings.environment == "production" and settings.secret_key.startswith("change-me"):
    raise RuntimeError("Set a strong SECRET_KEY in backend/.env before running in production.")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    # Warm up the detector and model so the first webcam request is fast
    from app.services.emotion_model import model_status
    from app.services.face_detector import get_face_detector

    try:
        log.info("Face detector backend: %s", get_face_detector().backend)
    except Exception as exc:  # noqa: BLE001
        log.error("Face detector failed to initialise: %s", exc)
    status = model_status()
    if status.get("loaded"):
        log.info("Emotion model ready (%s)", status.get("engine"))
    else:
        log.warning("Emotion model NOT loaded: %s", status.get("error"))
    yield


app = FastAPI(
    title="MoodSphere AI API",
    version="1.0.0",
    description="Facial-expression analysis, recommendations, analytics and assistant.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError):
    errors = []
    for e in exc.errors():
        field = ".".join(str(p) for p in e.get("loc", []) if p not in ("body", "query", "path"))
        msg = str(e.get("msg", "Invalid value")).removeprefix("Value error, ")
        errors.append({"field": field, "message": msg})
    first = errors[0] if errors else {"field": "", "message": "Invalid request"}
    message = f"{first['field']}: {first['message']}" if first["field"] else first["message"]
    return JSONResponse(status_code=422, content={"detail": {"code": "VALIDATION_ERROR", "message": message,
                                                               "errors": errors}})


app.include_router(auth.router)
app.include_router(emotion.router)
app.include_router(recommendations_router)
app.include_router(dashboard_router)
app.include_router(assistant_router)
app.include_router(health_router)

settings.upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")


@app.get("/", include_in_schema=False)
def root():
    return {"name": settings.app_name, "docs": "/docs", "health": "/api/health"}
