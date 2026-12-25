"""Shared constants and preprocessing for training, evaluation and inference.

The backend (backend/app/services/preprocess.py) implements the exact same
preprocessing and a unit test checks that both stay identical. If you change
anything here, change it there too and retrain.
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np

ML_DIR = Path(__file__).resolve().parent
DATASET_DIR = ML_DIR / "dataset"
MODELS_DIR = ML_DIR / "models"
REPORTS_DIR = ML_DIR / "reports"

IMG_SIZE = 48  # FER-2013 images are 48x48 grayscale
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def preprocess_face(face: np.ndarray, size: int = IMG_SIZE) -> np.ndarray:
    """Convert a cropped face (BGR, RGB or gray uint8) into model input.

    Steps: grayscale -> resize to size x size (INTER_AREA) -> float32 in [0, 1].
    Returns an array of shape (size, size, 1).
    """
    if face.ndim == 3 and face.shape[2] == 3:
        face = cv2.cvtColor(face, cv2.COLOR_BGR2GRAY)
    elif face.ndim == 3 and face.shape[2] == 4:
        face = cv2.cvtColor(face, cv2.COLOR_BGRA2GRAY)
    if face.shape[:2] != (size, size):
        face = cv2.resize(face, (size, size), interpolation=cv2.INTER_AREA)
    return (face.astype(np.float32) / 255.0)[..., None]


def load_split(split_dir: Path, classes: list[str] | None = None) -> tuple[np.ndarray, np.ndarray, list[str]]:
    """Load <split>/<class>/<image> folders into memory as (N,48,48,1) float32 arrays."""
    if classes is None:
        classes = sorted(d.name for d in split_dir.iterdir() if d.is_dir())
    xs, ys = [], []
    for idx, cls in enumerate(classes):
        for f in sorted((split_dir / cls).iterdir()):
            if f.suffix.lower() not in IMAGE_EXTS:
                continue
            img = cv2.imread(str(f), cv2.IMREAD_GRAYSCALE)
            if img is None:
                continue
            xs.append(preprocess_face(img))
            ys.append(idx)
    return np.stack(xs), np.array(ys, dtype=np.int64), classes


def save_meta(classes: list[str], extra: dict | None = None) -> Path:
    meta = {
        "classes": classes,
        "input_size": IMG_SIZE,
        "channels": 1,
        "color": "grayscale",
        "normalization": "pixel / 255.0",
        "resize_interpolation": "INTER_AREA",
        "face_crop_margin": 0.0,  # FER-2013 images are tight face crops (see backend config)
    }
    if extra:
        meta.update(extra)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    path = MODELS_DIR / "model_meta.json"
    path.write_text(json.dumps(meta, indent=2))
    return path
