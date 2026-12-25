<div align="center">

# 🌐 MoodSphere AI

### Your Face. Your Feelings. Our Intelligence.

Real-time facial expression analysis with personalised mood recommendations, built with a CNN trained on
FER-2013, MediaPipe face tracking, FastAPI and an animated 3D React interface.

![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-R3F-black?logo=three.js)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)
![TensorFlow](https://img.shields.io/badge/TensorFlow-Keras-ff6f00?logo=tensorflow&logoColor=white)
![MediaPipe](https://img.shields.io/badge/MediaPipe-Face-0097a7)
![Test accuracy](https://img.shields.io/badge/FER--2013%20test%20accuracy-62.5%25-8b5cf6)
![License](https://img.shields.io/badge/license-MIT-22e4ff)

<img src="docs/screenshots/landing.jpg" alt="MoodSphere AI landing page with holographic 3D head" width="100%" />

</div>

> **Important:** MoodSphere estimates *facial expressions*. Expressions are imperfect indicators of emotion, so
> results are not psychological assessments, and the recommendations are general wellbeing ideas, not medical
> or psychological treatment.

---

## ✨ Features

| Area | What it does |
|---|---|
| **Emotion Scanner** | Live webcam preview, MediaPipe face tracking (face box, eye contact, blink rate, head pose), throttled server-side expression analysis with smoothing, confidence scores for all 7 classes, plus Start, Pause, Stop camera, Capture snapshot and Analyze again |
| **Real ML model** | A CNN trained on **your** dataset (`ml/train.py`), evaluated on the held-out test split (`ml/evaluate.py`) and exported to ONNX for fast inference. Predictions are never random or hard-coded |
| **Recommendations** | A structured engine (`backend/app/data/recommendations.json`) with music (YouTube and Spotify links), activities, wellness, productivity and motivational messages for each expression |
| **Dashboard** | Totals, most frequent expression, today's count, average confidence, distribution donut, daily trend, monthly analytics, confidence breakdown and a model card. Filters: Today, 7 days, 30 days, All time. Built only from real saved records |
| **Mood history** | Filter, view, delete one record or clear everything. History is **opt-in**: only results are stored, never images |
| **AI assistant** | A rule-based wellbeing assistant that works offline, or Claude if you set `ANTHROPIC_API_KEY`. It is kept separate from the classifier: it never "detects" emotions itself. It includes a safety response for crisis messages |
| **Auth** | Sign up, login, logout, forgot and reset password, profile, avatar upload, change password, delete account and protected routes (JWT + bcrypt) |
| **3D UI** | A procedural holographic head with a scanning beam, orbiting mood orbs, a shader-based AI sphere, particles, floating geometry, mouse parallax and scroll animations. Rendering pauses when off-screen, and a CSS fallback is used when WebGL isn't available |

---

## 📸 Screenshots

| Emotion Scanner (live model output) | Mood dashboard (real saved results) |
|---|---|
| <img src="docs/screenshots/scanner.jpg" alt="Emotion scanner" /> | <img src="docs/screenshots/dashboard.jpg" alt="Dashboard" /> |
| **Recommendations** | **AI assistant** |
| <img src="docs/screenshots/recommendations.jpg" alt="Recommendations" /> | <img src="docs/screenshots/assistant.jpg" alt="Assistant" /> |

<p align="center"><img src="docs/screenshots/mobile.jpg" alt="Mobile layout" width="420" /><br/><sub>Fully responsive. The test face in the scanner screenshot is a FER-2013 test image, blurred here for privacy.</sub></p>

---

## 🧱 Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Three.js, React Three Fiber, Drei, Recharts, Lucide icons, MediaPipe Tasks Vision
- **Backend:** Python, FastAPI, SQLAlchemy (SQLite by default), PyJWT, bcrypt, OpenCV, MediaPipe, ONNX Runtime
- **ML:** TensorFlow/Keras CNN, scikit-learn metrics, tf2onnx export

## 🏗️ How it works

```
 Browser                                              FastAPI backend
 ┌───────────────────────────────┐                    ┌──────────────────────────────────────────┐
 │ Webcam ──► MediaPipe Face     │  1 frame / ~0.9 s  │ validate image ─► detect face (MediaPipe │
 │            Landmarker (local) │  (JPEG, no overlap)│ BlazeFace, Haar fallback) ─► square crop │
 │   • face box • eye contact    │ ─────────────────► │ ─► grayscale 48×48 /255 ─► CNN (ONNX)    │
 │   • blinks   • head pose      │                    │ ─► probabilities for 7 classes           │
 │                               │ ◄───────────────── │ (frame discarded; result saved only on   │
 │ smoothing ─► UI, 3D, charts   │   JSON result      │  snapshot + login + consent)             │
 └───────────────────────────────┘                    └──────────────────────────────────────────┘
```

---

## 📁 Project structure

```
moodsphere-ai/
├── frontend/                 React + Vite app
│   └── src/
│       ├── components/       UI kit (glass cards, buttons, modals, toasts…), navbar, footer, charts
│       ├── pages/            Landing, Scanner, Recommendations, Dashboard, History, Assistant, Profile, auth pages
│       ├── layouts/          Main layout, protected routes, page transitions
│       ├── hooks/            useWebcam, useFaceLandmarker (MediaPipe), useEmotionScanner, misc
│       ├── three/            HoloHead, AI orb, mood orbs, particles, performance-aware canvas
│       ├── services/api.ts   typed API client
│       ├── context/          Auth, Toasts, latest mood
│       ├── animations/       Framer Motion variants
│       ├── types/ utils/
├── backend/
│   ├── app/
│   │   ├── routes/           auth, emotion, recommendations, dashboard, assistant, health
│   │   ├── services/         face detector, emotion model, preprocessing, analytics, assistant, security, email
│   │   ├── models/           database tables
│   │   ├── schemas/          request/response validation
│   │   ├── data/             recommendations.json
│   │   └── utils/
│   ├── tests/test_api.py
│   └── requirements.txt
├── ml/
│   ├── dataset/              ← put your dataset here (git-ignored)
│   ├── models/               ← trained model files (git-ignored)
│   ├── reports/              confusion matrix, curves, classification report
│   ├── common.py             shared preprocessing (must match the backend)
│   ├── inspect_dataset.py  train.py  evaluate.py  predict.py
│   └── requirements.txt
├── .gitignore  .env.example  README.md
```

---

## 🚀 Getting started (local)

### Prerequisites
- **Python 3.11 or 3.12** (recommended: MediaPipe and TensorFlow wheels are available for these)
- **Node.js 20+** and npm
- A webcam, and Chrome, Edge or Firefox

### 1. Get the code
```bash
git clone https://github.com/Shehzad2004/MoodSphere_AI.git
cd MoodSphere_AI
```

### 2. Add the dataset and the model
- **Dataset:** extract FER-2013 (image-folder version) into `ml/dataset/` so you have `ml/dataset/train/<class>/…` and `ml/dataset/test/<class>/…` (see `ml/dataset/README.md`).
- **Model:** either train it (step 4), or, if you have the pre-trained files, copy `emotion_model.onnx`, `emotion_model.keras` and `model_meta.json` into `ml/models/`.

### 3. Backend
```bash
cd backend
python -m venv .venv                  # create an isolated Python environment
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt       # install FastAPI, OpenCV, MediaPipe, ONNX Runtime…
cp .env.example .env                  # then edit SECRET_KEY (Windows: copy .env.example .env)
```

### 4. Train and evaluate the model (skip if you already have the model files)
```bash
pip install -r ../ml/requirements.txt # TensorFlow, scikit-learn, tf2onnx…
python ../ml/inspect_dataset.py       # prints classes, counts, image sizes, imbalance
python ../ml/train.py                 # trains the CNN and saves ml/models/* (≈1 h on CPU, minutes on a GPU)
python ../ml/evaluate.py              # test-set accuracy, classification report, confusion matrix
python ../ml/predict.py some_photo.jpg   # optional: try a single image from the command line
```
Useful flags: `python ../ml/train.py --epochs 60 --width 48` (bigger and longer, best with a GPU; Google Colab works well).

### 5. Run the API
```bash
uvicorn app.main:app --reload --port 8000   # http://localhost:8000/docs has interactive API docs
```
On first start, the backend downloads MediaPipe's small face-detector model (≈230 KB). If that's not
possible (offline), it automatically falls back to OpenCV's Haar cascade.

### 6. Frontend (in a second terminal)
```bash
cd frontend
npm install          # installs packages and copies MediaPipe's WebAssembly files into public/
cp .env.example .env # optional; the defaults work for local development
npm run dev          # http://localhost:5173
```
Open **http://localhost:5173**, go to **Scanner** and allow camera access. In development, Vite proxies
`/api` to the backend, so no CORS setup is needed.

### 7. Run the tests
```bash
cd backend && pytest -q        # API, auth, history, analytics, assistant and preprocessing-consistency tests
cd frontend && npm run build   # type-check + production build
```

---

## 🔌 API reference

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account (`name`, `email`, `password`, `save_history` consent) |
| POST | `/api/auth/login` | Get a JWT access token |
| POST | `/api/auth/logout` | Log out (client discards the token) |
| GET / PUT | `/api/auth/profile` | Read or update name, email and the `save_history` privacy setting |
| POST / DELETE | `/api/auth/avatar` | Upload or remove profile picture |
| PUT | `/api/auth/password` | Change password |
| POST | `/api/auth/forgot-password` · `/api/auth/reset-password` | Password-reset flow (SMTP, or dev link) |
| DELETE | `/api/auth/account` | Delete account and all data |
| POST | `/api/emotion/predict` | `multipart/form-data` with `image` (JPEG/PNG/WebP ≤ 5 MB) and optional `save=true`. Returns expression, confidence, all probabilities and face box. Errors: `NO_FACE`, `MULTIPLE_FACES`, `INVALID_IMAGE`, `MODEL_UNAVAILABLE` |
| GET | `/api/emotion/history` | `?emotion=&range=today\|7d\|30d\|all&limit=&offset=` |
| DELETE | `/api/emotion/history/{id}` · `/api/emotion/history` | Delete one record or clear all |
| GET | `/api/recommendations/{emotion}` | Structured recommendations (`?seed=` to shuffle) |
| GET | `/api/dashboard/analytics` | `?range=…&tz_offset=…` aggregated real records |
| POST | `/api/assistant/chat` | `{ message, history, current_emotion }` |
| GET | `/api/health` · `/api/model` | Status, face detector in use, model card (real metrics) |

---

## 🧠 Model

- **Data:** FER-2013 (48×48 grayscale): 28,709 training and 7,178 test images across 7 classes (angry, disgust, fear, happy, neutral, sad, surprise). The data is strongly imbalanced (disgust ≈ 1.5%).
- **Preprocessing (identical in training and inference):** square face crop (framing calibrated to match FER-2013's tight crops) → grayscale → 48×48 (`INTER_AREA`) → `/255`. A unit test checks that the backend and training code produce the same values.
- **Architecture:** a VGG-style CNN (32→64→128→256 filters, BatchNorm, spatial dropout, global average pooling, dense head), about 1.2 M parameters.
- **Training:** stratified 90/10 train/validation split, augmentation (flip, rotation, zoom, shift, contrast), damped class weights for imbalance, label smoothing, AdamW with cosine decay, and early stopping on validation accuracy.
- **Outputs:** `ml/models/emotion_model.keras`, `emotion_model.onnx`, `model_meta.json`; reports in `ml/reports/` (curves, confusion matrix, classification report).

### Results (from the run used to build this repo)

Trained on a CPU for 28 epochs (~74 min) and evaluated on the **held-out FER-2013 test split (7,178 images)** with `ml/evaluate.py`:

| Metric | Value |
|---|---|
| Test accuracy | **62.5%** |
| Macro F1 | 0.584 |
| Best validation accuracy | 62.9% |

| Class | Precision | Recall | F1 |
|---|---|---|---|
| angry | 0.514 | 0.625 | 0.564 |
| disgust | 0.606 | 0.360 | 0.452 |
| fear | 0.466 | 0.360 | 0.406 |
| happy | 0.841 | 0.849 | 0.845 |
| neutral | 0.560 | 0.660 | 0.606 |
| sad | 0.496 | 0.475 | 0.485 |
| surprise | 0.791 | 0.681 | 0.732 |

For context, human agreement on FER-2013 is often quoted at around 65%. *Happy* and *surprise* are recognised
most reliably, while *fear*, *sad* and *disgust* are hardest. Accuracy on live webcam images can differ from
these test-set numbers. To improve it, retrain longer or with `--width 48` on a GPU.

<p align="center">
  <img src="ml/reports/confusion_matrix.png" width="46%" alt="Confusion matrix" />
  <img src="ml/reports/training_curves.png" width="52%" alt="Training curves" />
</p>


---

## 🔒 Privacy

- Webcam frames are processed **in memory** and never written to disk.
- Live tracking (MediaPipe Face Landmarker) runs **in the browser**.
- History is **opt-in**, and saves only the expression, confidence and timestamp, only when you capture a snapshot.
- Users can delete records, clear history or delete their account (cascade delete).
- Secrets live in `backend/.env`. Datasets, model weights, the database and uploads are git-ignored.

## 🛠️ Troubleshooting

| Problem | Fix |
|---|---|
| "Server unavailable" in the scanner | Start the backend (`uvicorn app.main:app --reload` in `backend/`) |
| "Emotion model unavailable" | Train the model (`python ../ml/train.py && python ../ml/evaluate.py`) or copy the model files into `ml/models/` |
| Camera permission denied | Allow the camera in the browser's site settings (padlock icon), then press *Try again* |
| Camera not available on a phone over the network | Browsers require **https** (or `localhost`) for the camera |
| "Browser tracking off" | MediaPipe's model couldn't load (offline). Emotion analysis still works through the server |
| `pip install mediapipe` fails | Use Python 3.11 or 3.12 |

## 📦 Trained model files

Model weights aren't committed. Download `moodsphere-trained-model.zip` from this repo's **Releases** page (if
published) and unzip it in the project root, so the files land in `ml/models/`. You can also train your own with
`ml/train.py`.

## ☁️ Deployment notes

- **Backend:** any Python host (Render, Railway, a VM). Set `ENVIRONMENT=production`, a strong `SECRET_KEY`, `CORS_ORIGINS`, `FRONTEND_URL`, and preferably a PostgreSQL `DATABASE_URL`. Upload the model files to `ml/models/` (or point `MODEL_DIR` to them).
- **Frontend:** `npm run build` and serve `frontend/dist` (Vercel, Netlify…). Set `VITE_API_URL` to the backend URL at build time, and add a SPA fallback to `index.html`.
- The camera only works over **https** in production.

## 👤 Author

**Shehzad**: [@Shehzad2004](https://github.com/Shehzad2004)

If you find this project useful, consider giving it a ⭐

## 📄 License

MIT. See [LICENSE](LICENSE). FER-2013 is subject to its own terms; check them before any commercial use.
