"""Loads the trained emotion classifier and runs inference.

Prefers the ONNX export (onnxruntime, lightweight). Falls back to the Keras
.keras file if ONNX is missing and TensorFlow is installed.
"""
from __future__ import annotations

import json
import logging
import threading
import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from app.config import get_settings
from app.services.preprocess import preprocess_face

log = logging.getLogger("moodsphere.model")
settings = get_settings()


class ModelNotAvailable(RuntimeError):
    pass


@dataclass
class EmotionResult:
    emotion: str
    confidence: float
    probabilities: dict[str, float]
    inference_ms: float


class EmotionModel:
    def __init__(self, model_dir: Path) -> None:
        meta_path = model_dir / "model_meta.json"
        if not meta_path.exists():
            raise ModelNotAvailable(
                f"No trained model found in {model_dir}. Train one first: python ml/train.py && python ml/evaluate.py"
            )
        self.meta = json.loads(meta_path.read_text())
        self.classes: list[str] = self.meta["classes"]
        self.input_size: int = int(self.meta.get("input_size", 48))
        self.margin: float = float(self.meta.get("face_crop_margin", 0.0))
        self._lock = threading.Lock()

        onnx_file = self.meta.get("onnx_file")
        if onnx_file and (model_dir / onnx_file).exists():
            import onnxruntime as ort

            opts = ort.SessionOptions()
            opts.intra_op_num_threads = 2
            self._sess = ort.InferenceSession(
                str(model_dir / onnx_file), sess_options=opts, providers=["CPUExecutionProvider"]
            )
            self._input = self._sess.get_inputs()[0].name
            self.engine = "onnxruntime"
        else:
            keras_file = model_dir / self.meta.get("model_file", "emotion_model.keras")
            if not keras_file.exists():
                raise ModelNotAvailable(f"Model file not found: {keras_file}")
            try:
                import keras
            except ImportError as exc:
                raise ModelNotAvailable("ONNX model missing and TensorFlow/Keras is not installed.") from exc
            self._keras = keras.models.load_model(keras_file)
            self.engine = "keras"
        log.info("Emotion model loaded (%s, classes=%s)", self.engine, self.classes)

    def predict_face(self, face_bgr: np.ndarray) -> EmotionResult:
        x = preprocess_face(face_bgr, self.input_size)[None]
        t0 = time.perf_counter()
        with self._lock:
            if self.engine == "onnxruntime":
                probs = self._sess.run(None, {self._input: x})[0][0]
            else:
                probs = self._keras(x, training=False).numpy()[0]
        ms = (time.perf_counter() - t0) * 1000
        probs = np.asarray(probs, dtype=np.float64)
        probs = probs / probs.sum()
        idx = int(probs.argmax())
        return EmotionResult(
            emotion=self.classes[idx],
            confidence=float(probs[idx]),
            probabilities={c: round(float(p), 4) for c, p in zip(self.classes, probs)},
            inference_ms=round(ms, 2),
        )

    def info(self) -> dict:
        keys = ("classes", "input_size", "val_accuracy", "test_accuracy", "test_macro_f1", "epochs_trained",
                "train_images")
        return {"engine": self.engine, **{k: self.meta.get(k) for k in keys}}


_model: EmotionModel | None = None
_model_error: str | None = None
_model_lock = threading.Lock()


def get_emotion_model() -> EmotionModel:
    """Load lazily once. Raises ModelNotAvailable with a helpful message."""
    global _model, _model_error
    if _model is None:
        with _model_lock:
            if _model is None:
                try:
                    _model = EmotionModel(settings.model_dir)
                    _model_error = None
                except ModelNotAvailable as exc:
                    _model_error = str(exc)
                    raise
    return _model


def model_status() -> dict:
    try:
        return {"loaded": True, **get_emotion_model().info()}
    except ModelNotAvailable as exc:
        return {"loaded": False, "error": str(exc)}
