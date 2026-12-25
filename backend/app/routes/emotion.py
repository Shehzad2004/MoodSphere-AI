"""Emotion prediction and history endpoints."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import Analysis, User
from app.schemas import AnalysisOut, FaceBox, HistoryOut, PredictionOut, RangeKey
from app.services.analytics import range_start
from app.services.emotion_model import ModelNotAvailable, get_emotion_model
from app.services.face_detector import get_face_detector
from app.services.preprocess import crop_with_margin
from app.services.recommendations import short_summary
from app.services.security import get_current_user, get_optional_user
from app.utils.images import FRAME_TYPES, decode_image, read_upload

router = APIRouter(prefix="/api/emotion", tags=["emotion"])
settings = get_settings()


def _analyse(img):
    detector = get_face_detector()
    faces = detector.detect(img)
    if not faces:
        raise HTTPException(
            422,
            {"code": "NO_FACE", "message": "No face detected. Face the camera in good, even lighting."},
        )
    if len(faces) > 1:
        raise HTTPException(
            422,
            {"code": "MULTIPLE_FACES", "faces": len(faces),
             "message": f"{len(faces)} faces detected. Please make sure only one person is in view."},
        )
    face = faces[0]
    model = get_emotion_model()
    margin = settings.face_crop_margin_mediapipe if detector.backend == "mediapipe" else settings.face_crop_margin_haar
    crop = crop_with_margin(img, (face.x, face.y, face.w, face.h), margin)
    if crop.size == 0:
        raise HTTPException(422,
                            {"code": "PROCESSING_FAILED", "message": "Could not crop the detected face."})
    result = model.predict_face(crop)
    H, W = img.shape[:2]
    box = FaceBox(x=face.x / W, y=face.y / H, width=face.w / W, height=face.h / H)
    return result, box, len(faces), detector.backend


@router.post("/predict", response_model=PredictionOut)
async def predict(
    image: UploadFile = File(..., description="Webcam frame or photo (JPEG/PNG/WebP, max 5 MB)"),
    save: bool = Form(False, description="Save the result to history (requires login + consent)"),
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    data = await read_upload(image, FRAME_TYPES, settings.max_upload_mb)
    img = decode_image(data)
    try:
        result, box, n_faces, detector = await run_in_threadpool(_analyse, img)
    except ModelNotAvailable as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE,
                            {"code": "MODEL_UNAVAILABLE", "message": str(exc)}) from exc
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR,
                            {"code": "PROCESSING_FAILED", "message": "Image processing failed. Please try again."}) from exc
    finally:
        del data  # the frame is never written anywhere

    saved, record_id = False, None
    if save and user is not None and user.save_history:
        rec = Analysis(
            user_id=user.id, emotion=result.emotion, confidence=result.confidence,
            probabilities=json.dumps(result.probabilities), recommendation_summary=short_summary(result.emotion),
        )
        db.add(rec)
        db.commit()
        saved, record_id = True, rec.id

    return PredictionOut(
        emotion=result.emotion, confidence=round(result.confidence, 4), probabilities=result.probabilities,
        face_box=box, faces_detected=n_faces, detector=detector, inference_ms=result.inference_ms,
        saved=saved, record_id=record_id,
    )


def _to_out(a: Analysis) -> AnalysisOut:
    created = a.created_at if a.created_at.tzinfo else a.created_at.replace(tzinfo=timezone.utc)
    return AnalysisOut(id=a.id, emotion=a.emotion, confidence=a.confidence,
                       probabilities=json.loads(a.probabilities), recommendation_summary=a.recommendation_summary,
                       created_at=created)


@router.get("/history", response_model=HistoryOut)
def history(
    emotion: str | None = Query(None, pattern="^(angry|disgust|fear|happy|neutral|sad|surprise)$"),
    range: RangeKey = Query("all"),  # noqa: A002
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = select(Analysis).where(Analysis.user_id == user.id)
    start = range_start(range)
    if start is not None:
        q = q.where(Analysis.created_at >= start)
    if emotion:
        q = q.where(Analysis.emotion == emotion)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    rows = db.scalars(q.order_by(Analysis.created_at.desc()).offset(offset).limit(limit)).all()
    return HistoryOut(items=[_to_out(a) for a in rows], total=total)


@router.delete("/history/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_record(record_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rec = db.get(Analysis, record_id)
    if not rec or rec.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Record not found.")
    db.delete(rec)
    db.commit()


@router.delete("/history", status_code=status.HTTP_200_OK)
def clear_history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    res = db.execute(delete(Analysis).where(Analysis.user_id == user.id))
    db.commit()
    return {"deleted": res.rowcount, "cleared_at": datetime.now(timezone.utc).isoformat()}
