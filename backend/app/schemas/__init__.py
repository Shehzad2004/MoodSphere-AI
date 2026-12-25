"""Pydantic request/response schemas (input validation for every endpoint)."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

EMOTIONS = ("angry", "disgust", "fear", "happy", "neutral", "sad", "surprise")
Emotion = Literal["angry", "disgust", "fear", "happy", "neutral", "sad", "surprise"]
RangeKey = Literal["today", "7d", "30d", "all"]


def _strong_password(v: str) -> str:
    if not any(c.isalpha() for c in v) or not any(c.isdigit() for c in v):
        raise ValueError("Password must contain at least one letter and one number")
    return v


# ---------- Auth ----------
class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    save_history: bool = False  # explicit consent to store analysis results

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Name must have at least 2 characters")
        return v

    @field_validator("password")
    @classmethod
    def strong_password(cls, v: str) -> str:
        return _strong_password(v)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    avatar_url: str | None = None
    save_history: bool
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProfileUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    email: EmailStr | None = None
    save_history: bool | None = None


class PasswordChangeIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def strong_password(cls, v: str) -> str:
        return _strong_password(v)


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def strong_password(cls, v: str) -> str:
        return _strong_password(v)


class DeleteAccountIn(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class MessageOut(BaseModel):
    message: str
    dev_reset_url: str | None = None


# ---------- Emotion ----------
class FaceBox(BaseModel):
    x: float
    y: float
    width: float
    height: float


class PredictionOut(BaseModel):
    emotion: Emotion
    confidence: float
    probabilities: dict[str, float]
    face_box: FaceBox
    faces_detected: int
    detector: str
    inference_ms: float
    saved: bool = False
    record_id: int | None = None
    disclaimer: str = (
        "This is an estimate of your facial expression, not a definitive reading of how you feel."
    )


class AnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    emotion: Emotion
    confidence: float
    probabilities: dict[str, float]
    recommendation_summary: str | None
    created_at: datetime


class HistoryOut(BaseModel):
    items: list[AnalysisOut]
    total: int


# ---------- Assistant ----------
class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=20)
    current_emotion: Emotion | None = None


class ChatOut(BaseModel):
    reply: str
    source: Literal["rule-based", "llm"]
    suggestions: list[str] = []
