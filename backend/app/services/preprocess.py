"""Model-input preprocessing. MUST stay identical to ml/common.py::preprocess_face.

tests/test_preprocess.py verifies both implementations give the same output.
"""
from __future__ import annotations

import cv2
import numpy as np


def preprocess_face(face: np.ndarray, size: int = 48) -> np.ndarray:
    """Cropped face (BGR/BGRA/gray uint8) -> (size, size, 1) float32 in [0, 1]."""
    if face.ndim == 3 and face.shape[2] == 3:
        face = cv2.cvtColor(face, cv2.COLOR_BGR2GRAY)
    elif face.ndim == 3 and face.shape[2] == 4:
        face = cv2.cvtColor(face, cv2.COLOR_BGRA2GRAY)
    if face.shape[:2] != (size, size):
        face = cv2.resize(face, (size, size), interpolation=cv2.INTER_AREA)
    return (face.astype(np.float32) / 255.0)[..., None]


def crop_with_margin(img: np.ndarray, box: tuple[int, int, int, int], margin: float) -> np.ndarray:
    """Crop (x, y, w, h) with a relative margin, made square so faces are not distorted."""
    x, y, w, h = box
    cx, cy = x + w / 2, y + h / 2
    side = max(w, h) * (1 + 2 * margin)
    x0, y0 = int(round(cx - side / 2)), int(round(cy - side / 2))
    x1, y1 = int(round(cx + side / 2)), int(round(cy + side / 2))
    H, W = img.shape[:2]
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
    return img[y0:y1, x0:x1]
