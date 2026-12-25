"""Evaluate the trained model on the held-out test split.

Produces: overall accuracy, per-class precision/recall/F1 (classification
report), a confusion matrix image and a JSON summary used by the website's
"Model" section.

Usage:
    python ml/evaluate.py
"""
from __future__ import annotations

import json
import os

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

import numpy as np  # noqa: E402
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score  # noqa: E402

from common import DATASET_DIR, MODELS_DIR, REPORTS_DIR, load_split  # noqa: E402


def plot_confusion(cm: np.ndarray, classes: list[str], path) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    norm = cm / cm.sum(axis=1, keepdims=True)
    fig, ax = plt.subplots(figsize=(7, 6))
    im = ax.imshow(norm, cmap="magma", vmin=0, vmax=1)
    ax.set_xticks(range(len(classes)), classes, rotation=45, ha="right")
    ax.set_yticks(range(len(classes)), classes)
    ax.set_xlabel("Predicted")
    ax.set_ylabel("True")
    ax.set_title("Confusion matrix (row-normalised)")
    for i in range(len(classes)):
        for j in range(len(classes)):
            ax.text(j, i, f"{norm[i, j]:.2f}\n({cm[i, j]})", ha="center", va="center", fontsize=7,
                    color="black" if norm[i, j] > 0.5 else "white")
    fig.colorbar(im, ax=ax, fraction=0.046)
    fig.tight_layout()
    fig.savefig(path, dpi=130)
    plt.close(fig)


def main() -> None:
    meta = json.loads((MODELS_DIR / "model_meta.json").read_text())
    classes = meta["classes"]
    print("Loading test images ...")
    x, y, _ = load_split(DATASET_DIR / "test", classes)

    onnx_path = MODELS_DIR / (meta.get("onnx_file") or "")
    if meta.get("onnx_file") and onnx_path.exists():
        import onnxruntime as ort

        sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
        name = sess.get_inputs()[0].name
        probs = np.concatenate([sess.run(None, {name: x[i:i + 512]})[0] for i in range(0, len(x), 512)])
        engine = "onnxruntime"
    else:
        import keras

        model = keras.models.load_model(MODELS_DIR / meta["model_file"])
        probs = model.predict(x, batch_size=512, verbose=0)
        engine = "keras"

    pred = probs.argmax(1)
    acc = accuracy_score(y, pred)
    macro_f1 = f1_score(y, pred, average="macro")
    report = classification_report(y, pred, target_names=classes, digits=3)
    report_dict = classification_report(y, pred, target_names=classes, output_dict=True)
    cm = confusion_matrix(y, pred)

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    plot_confusion(cm, classes, REPORTS_DIR / "confusion_matrix.png")
    (REPORTS_DIR / "classification_report.txt").write_text(report)
    summary = {
        "engine": engine,
        "test_images": int(len(y)),
        "accuracy": round(float(acc), 4),
        "macro_f1": round(float(macro_f1), 4),
        "per_class": {c: {k: round(float(v), 4) for k, v in report_dict[c].items()} for c in classes},
        "confusion_matrix": cm.tolist(),
        "classes": classes,
    }
    (REPORTS_DIR / "evaluation.json").write_text(json.dumps(summary, indent=2))

    # Store test metrics in the model metadata so the API can expose them honestly
    meta["test_accuracy"] = summary["accuracy"]
    meta["test_macro_f1"] = summary["macro_f1"]
    (MODELS_DIR / "model_meta.json").write_text(json.dumps(meta, indent=2))

    print(f"\nEngine: {engine}")
    print(f"Test accuracy: {acc:.4f}   Macro F1: {macro_f1:.4f}   ({len(y)} images)\n")
    print(report)
    print(f"Saved confusion matrix and reports to {REPORTS_DIR}")


if __name__ == "__main__":
    main()
