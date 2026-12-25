"""Application settings, read from environment variables / backend/.env."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "MoodSphere AI"
    environment: str = "development"  # development | production
    debug: bool = True

    # Security — ALWAYS override SECRET_KEY in .env for anything other than local dev
    secret_key: str = "change-me-in-.env-this-is-only-for-local-development"
    access_token_expire_minutes: int = 60 * 24 * 7
    jwt_algorithm: str = "HS256"

    # Storage
    database_url: str = f"sqlite:///{BACKEND_DIR / 'moodsphere.db'}"
    upload_dir: Path = BACKEND_DIR / "uploads"
    max_upload_mb: float = 5.0

    # CORS — comma-separated list of allowed frontend origins
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    frontend_url: str = "http://localhost:5173"

    # ML
    model_dir: Path = PROJECT_DIR / "ml" / "models"
    face_detector: str = "auto"  # auto | mediapipe | haar
    mediapipe_model_path: Path = BACKEND_DIR / "app" / "assets" / "blaze_face_short_range.tflite"
    mediapipe_model_url: str = (
        "https://storage.googleapis.com/mediapipe-models/face_detector/"
        "blaze_face_short_range/float16/latest/blaze_face_short_range.tflite"
    )
    min_face_size_px: int = 40
    # Extra margin around the detected face box before resizing to 48x48. FER-2013 images are tight
    # face crops; Haar boxes already match that framing (calibrated on training images: margin 0 is best),
    # MediaPipe BlazeFace boxes are slightly tighter, so they get a small margin.
    face_crop_margin_haar: float = 0.0
    face_crop_margin_mediapipe: float = 0.1

    # Optional: email for password reset (if empty, the reset link is printed to the console)
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "MoodSphere AI <no-reply@moodsphere.local>"

    # Optional: LLM for the assistant (if empty, a rule-based assistant is used)
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-sonnet-5-5"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
