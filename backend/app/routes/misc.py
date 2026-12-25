"""Recommendations, dashboard analytics, assistant and health endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User
from app.schemas import ChatIn, ChatOut, RangeKey
from app.services import assistant
from app.services.analytics import compute_analytics
from app.services.emotion_model import model_status
from app.services.face_detector import get_face_detector
from app.services.recommendations import available_emotions, get_recommendations
from app.services.security import get_current_user

settings = get_settings()
recommendations_router = APIRouter(prefix="/api/recommendations", tags=["recommendations"])
dashboard_router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])
assistant_router = APIRouter(prefix="/api/assistant", tags=["assistant"])
health_router = APIRouter(prefix="/api", tags=["health"])


@recommendations_router.get("")
def list_emotions():
    return {"emotions": available_emotions()}


@recommendations_router.get("/{emotion}")
def recommendations(emotion: str, seed: int | None = Query(None, ge=0, le=1_000_000)):
    rec = get_recommendations(emotion.lower(), seed)
    if rec is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Unknown emotion '{emotion}'. Use one of {available_emotions()}.")
    return rec


@dashboard_router.get("/analytics")
def analytics(
    range: RangeKey = Query("7d"),  # noqa: A002
    tz_offset: int = Query(0, ge=-840, le=840, description="Minutes east of UTC (e.g. +300 for UTC+5)"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return compute_analytics(db, user.id, range, tz_offset)


@assistant_router.post("/chat", response_model=ChatOut)
async def chat(body: ChatIn):
    return await assistant.chat(body.message, [t.model_dump() for t in body.history], body.current_emotion)


@health_router.get("/health")
def health():
    try:
        detector = get_face_detector().backend
    except Exception as exc:  # noqa: BLE001
        detector = f"unavailable: {exc}"
    model = model_status()
    return {
        "status": "ok" if model.get("loaded") else "degraded",
        "app": settings.app_name,
        "model": model,
        "face_detector": detector,
        "assistant": "llm" if settings.anthropic_api_key else "rule-based",
    }


@health_router.get("/model")
def model_card():
    """Model card for the website (metrics come from ml/evaluate.py, never invented)."""
    return model_status()
