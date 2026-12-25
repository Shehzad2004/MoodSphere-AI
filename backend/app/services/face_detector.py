"""Face detection: MediaPipe BlazeFace (preferred) with OpenCV Haar cascade fallback.

MediaPipe needs a small model file (~230 KB). It is downloaded automatically on
first use into backend/app/assets/. If the download is not possible (offline),
the OpenCV Haar cascade bundled with opencv-python is used instead.
"""
from __future__ import annotations

import logging
import os
import threading
import urllib.request
from dataclasses import dataclass

import cv2
import numpy as np

from app.config import get_settings

log = logging.getLogger("moodsphere.face")
settings = get_settings()


@dataclass
class Face:
    x: int
    y: int
    w: int
    h: int
    score: float

    @property
    def area(self) -> int:
        return self.w * self.h


class FaceDetector:
    def __init__(self) -> None:
        self.backend = "none"
        self._mp = None
        self._haar = None
        self._lock = threading.Lock()
        self._init()

    # ---------- setup ----------
    def _init(self) -> None:
        choice = settings.face_detector.lower()
        if choice in ("auto", "mediapipe") and self._init_mediapipe():
            self.backend = "mediapipe"
            return
        if choice == "mediapipe":
            log.warning("MediaPipe requested but unavailable; falling back to Haar cascade.")
        self._init_haar()
        self.backend = "opencv-haar"

    def _ensure_mp_model(self) -> bool:
        path = settings.mediapipe_model_path
        if path.exists() and path.stat().st_size > 10_000:
            return True
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            log.info("Downloading MediaPipe face model to %s ...", path)
            tmp = path.with_suffix(".part")
            urllib.request.urlretrieve(settings.mediapipe_model_url, tmp)  # noqa: S310 (fixed https URL)
            tmp.replace(path)
            return True
        except Exception as exc:  # noqa: BLE001
            log.warning("Could not download the MediaPipe face model (%s).", exc)
            return False

    def _init_mediapipe(self) -> bool:
        try:
            import mediapipe as mp
            from mediapipe.tasks.python import BaseOptions, vision

            if not self._ensure_mp_model():
                return False
            options = vision.FaceDetectorOptions(
                base_options=BaseOptions(model_asset_path=str(settings.mediapipe_model_path)),
                min_detection_confidence=0.5,
            )
            self._mp = (mp, vision.FaceDetector.create_from_options(options))
            log.info("Face detector: MediaPipe BlazeFace")
            return True
        except Exception as exc:  # noqa: BLE001
            log.warning("MediaPipe face detector unavailable (%s).", exc)
            return False

    def _init_haar(self) -> None:
        path = os.path.join(cv2.data.haarcascades, "haarcascade_frontalface_default.xml")
        self._haar = cv2.CascadeClassifier(path)
        if self._haar.empty():
            raise RuntimeError(f"Could not load Haar cascade from {path}. Install opencv-python-headless<5.")
        log.info("Face detector: OpenCV Haar cascade")

    # ---------- detection ----------
    def detect(self, bgr: np.ndarray) -> list[Face]:
        faces = self._detect_mediapipe(bgr) if self.backend == "mediapipe" else self._detect_haar(bgr)
        faces = [f for f in faces if min(f.w, f.h) >= settings.min_face_size_px]
        if not faces:
            return []
        # Ignore tiny detections far smaller than the main face (background noise / posters)
        largest = max(f.area for f in faces)
        faces = [f for f in faces if f.area >= 0.2 * largest]
        return sorted(faces, key=lambda f: f.area, reverse=True)

    def _detect_mediapipe(self, bgr: np.ndarray) -> list[Face]:
        mp, detector = self._mp
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
        with self._lock:  # the task object is not thread-safe
            result = detector.detect(image)
        out = []
        H, W = bgr.shape[:2]
        for det in result.detections:
            b = det.bounding_box
            x, y = max(0, b.origin_x), max(0, b.origin_y)
            w, h = min(W - x, b.width), min(H - y, b.height)
            score = det.categories[0].score if det.categories else 1.0
            out.append(Face(int(x), int(y), int(w), int(h), float(score)))
        return out

    def _detect_haar(self, bgr: np.ndarray) -> list[Face]:
        gray = cv2.equalizeHist(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY))
        rects = self._haar.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=6, minSize=(48, 48))
        return [Face(int(x), int(y), int(w), int(h), 1.0) for (x, y, w, h) in rects]


_detector: FaceDetector | None = None
_detector_lock = threading.Lock()


def get_face_detector() -> FaceDetector:
    global _detector
    if _detector is None:
        with _detector_lock:
            if _detector is None:
                _detector = FaceDetector()
    return _detector
