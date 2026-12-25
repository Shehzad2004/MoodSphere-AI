"""Upload validation and image decoding helpers."""
from __future__ import annotations

import cv2
import numpy as np
from fastapi import HTTPException, UploadFile, status

FRAME_TYPES = {"image/jpeg", "image/png", "image/webp"}
AVATAR_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_SIDE = 1280  # larger frames are downscaled before detection (faster, same accuracy)


async def read_upload(file: UploadFile, allowed: set[str], max_mb: float) -> bytes:
    if file.content_type not in allowed:
        raise HTTPException(
            status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            f"Unsupported file type '{file.content_type}'. Use JPEG, PNG or WebP.",
        )
    data = await file.read(int(max_mb * 1024 * 1024) + 1)
    if len(data) == 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The uploaded image is empty.")
    if len(data) > max_mb * 1024 * 1024:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"Image is larger than {max_mb:g} MB.")
    return data


def decode_image(data: bytes) -> np.ndarray:
    arr = np.frombuffer(data, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None or img.size == 0:
        raise HTTPException(422,
                            {"code": "INVALID_IMAGE", "message": "Could not decode the image."})
    h, w = img.shape[:2]
    if min(h, w) < 64:
        raise HTTPException(422,
                            {"code": "IMAGE_TOO_SMALL", "message": "Image is too small to analyse (min 64px)."})
    if max(h, w) > MAX_SIDE:
        scale = MAX_SIDE / max(h, w)
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    return img
