"""API tests. Run from backend/:  pytest -q"""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

import cv2
import numpy as np
import pytest

TMP = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{TMP}/test.db"
os.environ["UPLOAD_DIR"] = f"{TMP}/uploads"
os.environ["DEBUG"] = "true"
os.environ["ANTHROPIC_API_KEY"] = ""

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.services.emotion_model import model_status  # noqa: E402

PROJECT = Path(__file__).resolve().parents[2]
client = TestClient(app)
client.__enter__()  # run lifespan (create tables)


def _register(email="ali@example.com", consent=True):
    r = client.post("/api/auth/register", json={"name": "Ali Khan", "email": email, "password": "secret123",
                                                 "save_history": consent})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _jpeg(img: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


def _face_frame() -> bytes | None:
    """Build a webcam-like frame from a dataset face, if the dataset is present."""
    folder = PROJECT / "ml" / "dataset" / "test" / "happy"
    if not folder.exists():
        return None
    detector_ok = None
    from app.services.face_detector import get_face_detector

    det = get_face_detector()
    for f in sorted(folder.iterdir())[:60]:
        face = cv2.imread(str(f))
        big = cv2.resize(face, (220, 220), interpolation=cv2.INTER_CUBIC)
        canvas = np.full((480, 640, 3), 40, np.uint8)
        canvas[130:350, 210:430] = big
        if len(det.detect(canvas)) == 1:
            detector_ok = canvas
            break
    return _jpeg(detector_ok) if detector_ok is not None else None


def test_health():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["face_detector"] in ("mediapipe", "opencv-haar")


def test_auth_flow():
    h = _register("flow@example.com")
    assert client.get("/api/auth/profile", headers=h).json()["email"] == "flow@example.com"
    assert client.post("/api/auth/register", json={"name": "X Y", "email": "flow@example.com",
                                                    "password": "secret123"}).status_code == 409
    bad = client.post("/api/auth/login", json={"email": "flow@example.com", "password": "wrong"})
    assert bad.status_code == 401
    ok = client.post("/api/auth/login", json={"email": "FLOW@example.com", "password": "secret123"})
    assert ok.status_code == 200
    assert client.get("/api/auth/profile").status_code == 401
    # weak password rejected with a readable message
    weak = client.post("/api/auth/register", json={"name": "A B", "email": "w@example.com", "password": "abcdefgh"})
    assert weak.status_code == 422 and "number" in weak.json()["detail"]["message"]


def test_profile_update_and_password_reset():
    h = _register("reset@example.com")
    r = client.put("/api/auth/profile", headers=h, json={"name": "New Name", "save_history": False})
    assert r.json()["name"] == "New Name" and r.json()["save_history"] is False
    fr = client.post("/api/auth/forgot-password", json={"email": "reset@example.com"})
    link = fr.json()["dev_reset_url"]
    assert link and "token=" in link
    token = link.split("token=")[1]
    assert client.post("/api/auth/reset-password", json={"token": token, "new_password": "newpass99"}).status_code == 200
    assert client.post("/api/auth/reset-password", json={"token": token, "new_password": "newpass99"}).status_code == 400
    assert client.post("/api/auth/login", json={"email": "reset@example.com", "password": "newpass99"}).status_code == 200
    # unknown email: same generic answer, no link
    assert client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"}).json()["dev_reset_url"] is None


def test_avatar_upload():
    h = _register("avatar@example.com")
    img = np.random.randint(0, 255, (300, 400, 3), np.uint8)
    r = client.post("/api/auth/avatar", headers=h, files={"file": ("a.jpg", _jpeg(img), "image/jpeg")})
    assert r.status_code == 200 and r.json()["avatar_url"].endswith(".jpg")
    path = r.json()["avatar_url"].split("/uploads/")[1]
    assert client.get(f"/uploads/{path}").status_code == 200


def test_recommendations():
    for e in ("happy", "sad", "angry", "fear", "surprise", "disgust", "neutral"):
        r = client.get(f"/api/recommendations/{e}")
        assert r.status_code == 200
        cats = r.json()["categories"]
        assert set(cats) == {"music", "activities", "wellness", "productivity", "motivation"}
        assert cats["music"][0]["links"]["youtube"].startswith("https://www.youtube.com/")
    assert client.get("/api/recommendations/bored").status_code == 404


def test_predict_validation():
    assert client.post("/api/emotion/predict", files={"image": ("a.txt", b"hello", "text/plain")}).status_code == 415
    blank = _jpeg(np.full((480, 640, 3), 120, np.uint8))
    r = client.post("/api/emotion/predict", files={"image": ("f.jpg", blank, "image/jpeg")})
    if model_status()["loaded"]:
        assert r.status_code == 422 and r.json()["detail"]["code"] == "NO_FACE"
    garbage = client.post("/api/emotion/predict", files={"image": ("f.jpg", b"\xff\xd8garbage", "image/jpeg")})
    assert garbage.status_code == 422 and garbage.json()["detail"]["code"] == "INVALID_IMAGE"


@pytest.mark.skipif(not model_status()["loaded"], reason="model not trained yet")
def test_predict_history_and_analytics():
    frame = _face_frame()
    if frame is None:
        pytest.skip("dataset not available to build a test face")
    h = _register("predict@example.com", consent=True)
    # guest prediction works but is never saved
    g = client.post("/api/emotion/predict", files={"image": ("f.jpg", frame, "image/jpeg")}, data={"save": "true"})
    assert g.status_code == 200, g.text
    body = g.json()
    assert body["saved"] is False
    assert abs(sum(body["probabilities"].values()) - 1) < 0.01
    assert body["emotion"] in body["probabilities"]
    # logged-in + consent + save=true -> saved
    s = client.post("/api/emotion/predict", headers=h, files={"image": ("f.jpg", frame, "image/jpeg")},
                    data={"save": "true"})
    assert s.json()["saved"] is True
    # live scan (save=false) -> not saved
    client.post("/api/emotion/predict", headers=h, files={"image": ("f.jpg", frame, "image/jpeg")})
    hist = client.get("/api/emotion/history", headers=h).json()
    assert hist["total"] == 1
    a = client.get("/api/dashboard/analytics?range=today", headers=h).json()
    assert a["total_analyses"] == 1 and a["today_count"] == 1 and len(a["daily_trend"]) == 7
    rid = hist["items"][0]["id"]
    assert client.delete(f"/api/emotion/history/{rid}", headers=h).status_code == 204
    assert client.get("/api/emotion/history", headers=h).json()["total"] == 0


def test_history_requires_consent():
    h = _register("noconsent@example.com", consent=False)
    if not model_status()["loaded"]:
        pytest.skip("model not trained yet")
    frame = _face_frame()
    if frame is None:
        pytest.skip("no test face")
    r = client.post("/api/emotion/predict", headers=h, files={"image": ("f.jpg", frame, "image/jpeg")},
                    data={"save": "true"})
    assert r.json()["saved"] is False


def test_assistant():
    r = client.post("/api/assistant/chat", json={"message": "Explain my detected expression", "current_emotion": "sad"})
    assert r.status_code == 200 and r.json()["source"] == "rule-based" and "estimate" in r.json()["reply"]
    crisis = client.post("/api/assistant/chat", json={"message": "I want to die"})
    assert "findahelpline" in crisis.json()["reply"]
    music = client.post("/api/assistant/chat", json={"message": "Suggest calming music", "current_emotion": "angry"})
    assert "Music ideas" in music.json()["reply"]


def test_delete_account():
    h = _register("delete@example.com")
    assert client.request("DELETE", "/api/auth/account", headers=h, json={"password": "nope"}).status_code == 400
    assert client.request("DELETE", "/api/auth/account", headers=h, json={"password": "secret123"}).status_code == 200
    assert client.get("/api/auth/profile", headers=h).status_code == 401


def test_preprocess_matches_training():
    sys.path.insert(0, str(PROJECT / "ml"))
    from common import preprocess_face as train_pre

    from app.services.preprocess import preprocess_face as api_pre

    img = np.random.randint(0, 255, (173, 151, 3), np.uint8)
    assert np.array_equal(train_pre(img), api_pre(img))
