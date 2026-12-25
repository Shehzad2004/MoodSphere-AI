"""Predict the facial expression in an image file from the command line.

Detects the face (MediaPipe if its model is available, otherwise OpenCV Haar
cascade), crops it with the same margin the backend uses, preprocesses it
exactly like training and prints the probabilities.

Usage:
    python ml/predict.py path/to/photo.jpg
"""
from __future__ import annotations

import argparse
import json
import os

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

import cv2  # noqa: E402
import numpy as np  # noqa: E402

from common import MODELS_DIR, preprocess_face  # noqa: E402


def detect_largest_face(bgr: np.ndarray) -> tuple[int, int, int, int] | None:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    cascade = cv2.CascadeClassifier(os.path.join(cv2.data.haarcascades, "haarcascade_frontalface_default.xml"))
    faces = cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(40, 40))
    if len(faces) == 0:
        return None
    return tuple(max(faces, key=lambda f: f[2] * f[3]))


def crop(bgr: np.ndarray, box, margin: float) -> np.ndarray:
    """Square crop with relative margin — identical to the backend's crop_with_margin."""
    x, y, w, h = box
    cx, cy = x + w / 2, y + h / 2
    side = max(w, h) * (1 + 2 * margin)
    x0, y0 = int(round(cx - side / 2)), int(round(cy - side / 2))
    x1, y1 = int(round(cx + side / 2)), int(round(cy + side / 2))
    H, W = bgr.shape[:2]
    return bgr[max(0, y0): min(H, y1), max(0, x0): min(W, x1)]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("--no-detect", action="store_true", help="image is already a cropped face")
    args = ap.parse_args()

    meta = json.loads((MODELS_DIR / "model_meta.json").read_text())
    classes = meta["classes"]
    img = cv2.imread(args.image)
    if img is None:
        raise SystemExit(f"Could not read {args.image}")

    if args.no_detect:
        face = img
    else:
        box = detect_largest_face(img)
        if box is None:
            raise SystemExit("No face detected. Try a clearer, front-facing photo or use --no-detect.")
        face = crop(img, box, meta.get("face_crop_margin", 0.0))

    x = preprocess_face(face)[None]
    if meta.get("onnx_file") and (MODELS_DIR / meta["onnx_file"]).exists():
        import onnxruntime as ort

        sess = ort.InferenceSession(str(MODELS_DIR / meta["onnx_file"]), providers=["CPUExecutionProvider"])
        probs = sess.run(None, {sess.get_inputs()[0].name: x})[0][0]
    else:
        import keras

        probs = keras.models.load_model(MODELS_DIR / meta["model_file"]).predict(x, verbose=0)[0]

    order = np.argsort(probs)[::-1]
    print(f"Estimated facial expression: {classes[order[0]]} ({probs[order[0]] * 100:.1f}%)")
    for i in order:
        print(f"  {classes[i]:<9} {probs[i] * 100:5.1f}%  {'#' * int(probs[i] * 40)}")


if __name__ == "__main__":
    main()
