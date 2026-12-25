"""Train the MoodSphere facial-expression classifier on your dataset.

Pipeline: load images -> stratified train/validation split -> data augmentation
-> VGG-style CNN (fast enough to train on a CPU) -> class-weighted training
with label smoothing and cosine learning-rate decay -> early stopping on
validation accuracy -> save best model (.keras), ONNX export, metadata,
training history and accuracy/loss curves.

Usage:
    python ml/train.py                       # defaults (good on CPU)
    python ml/train.py --epochs 60 --width 48 # bigger/longer (better with a GPU)

Outputs (ml/models/):  emotion_model.keras, emotion_model.onnx, model_meta.json
Outputs (ml/reports/): history.json, training_curves.png
"""
from __future__ import annotations

import argparse
import json
import os
import time

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

import numpy as np  # noqa: E402
from sklearn.model_selection import train_test_split  # noqa: E402

from common import DATASET_DIR, IMG_SIZE, MODELS_DIR, REPORTS_DIR, load_split, save_meta  # noqa: E402

import keras  # noqa: E402
import tensorflow as tf  # noqa: E402
from keras import layers  # noqa: E402


def build_model(num_classes: int, width: int = 32, dropout: float = 0.35) -> keras.Model:
    """VGG-style CNN tuned for 48x48 faces and fast CPU training (~1.2M params at width 32).

    Block 1 uses a single conv at full resolution (the most expensive layer on CPU),
    later blocks use two stacked 3x3 convs. BatchNorm + dropout for regularisation.
    """

    def conv_bn(x, filters):
        x = layers.Conv2D(filters, 3, padding="same", use_bias=False)(x)
        x = layers.BatchNormalization()(x)
        return layers.Activation("relu")(x)

    inputs = keras.Input(shape=(IMG_SIZE, IMG_SIZE, 1), name="face")
    x = conv_bn(inputs, width)                                   # 48x48
    x = layers.MaxPooling2D()(x)
    for i, mult in enumerate((2, 4, 8)):                         # 24 -> 12 -> 6
        x = conv_bn(x, width * mult)
        x = conv_bn(x, width * mult)
        x = layers.MaxPooling2D()(x)
        x = layers.SpatialDropout2D(0.05 * (i + 1))(x)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(dropout)(x)
    x = layers.Dense(256, activation="relu")(x)
    x = layers.Dropout(dropout / 2)(x)
    outputs = layers.Dense(num_classes, activation="softmax", name="probabilities")(x)
    return keras.Model(inputs, outputs, name="moodsphere_emotion_cnn")


def make_augmenter() -> keras.Sequential:
    return keras.Sequential(
        [
            layers.RandomFlip("horizontal"),
            layers.RandomRotation(0.04, fill_mode="nearest"),
            layers.RandomZoom((-0.08, 0.08), fill_mode="nearest"),
            layers.RandomTranslation(0.06, 0.06, fill_mode="nearest"),
            layers.RandomContrast(0.1),
        ],
        name="augment",
    )


def class_weights(y: np.ndarray, n: int, power: float) -> dict[int, float]:
    """Inverse-frequency weights, damped by `power` (0 = none, 1 = full balance)."""
    counts = np.bincount(y, minlength=n).astype(np.float64)
    w = (counts.sum() / (n * counts)) ** power
    w = w / w.mean()
    return {i: float(w[i]) for i in range(n)}


def plot_curves(history: dict, path) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, axes = plt.subplots(1, 2, figsize=(11, 4))
    axes[0].plot(history["accuracy"], label="train")
    axes[0].plot(history["val_accuracy"], label="validation")
    axes[0].set_title("Accuracy")
    axes[1].plot(history["loss"], label="train")
    axes[1].plot(history["val_loss"], label="validation")
    axes[1].set_title("Loss")
    for ax in axes:
        ax.set_xlabel("epoch")
        ax.grid(alpha=0.3)
        ax.legend()
    fig.tight_layout()
    fig.savefig(path, dpi=120)
    plt.close(fig)


def export_onnx(model: keras.Model, path) -> bool:
    """Export to ONNX so the backend can run with lightweight onnxruntime."""
    try:
        import tf2onnx

        spec = (tf.TensorSpec((None, IMG_SIZE, IMG_SIZE, 1), tf.float32, name="face"),)
        tf2onnx.convert.from_keras(model, input_signature=spec, opset=17, output_path=str(path))
        return True
    except Exception as exc:  # noqa: BLE001
        print(f"[warn] ONNX export failed ({exc!r}); the backend will fall back to the .keras model.")
        return False


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=28)
    ap.add_argument("--batch", type=int, default=128)
    ap.add_argument("--lr", type=float, default=1.5e-3)
    ap.add_argument("--width", type=int, default=32)
    ap.add_argument("--val-split", type=float, default=0.1)
    ap.add_argument("--class-weight-power", type=float, default=0.35)
    ap.add_argument("--patience", type=int, default=8)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--limit", type=int, default=0, help="debug: use only N training images")
    args = ap.parse_args()

    keras.utils.set_random_seed(args.seed)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    t0 = time.time()
    print("Loading training images ...")
    x_all, y_all, classes = load_split(DATASET_DIR / "train")
    print(f"Loaded {len(x_all)} images, classes={classes} in {time.time() - t0:.1f}s")
    if args.limit:  # random subset for quick debugging runs
        pick = np.random.default_rng(args.seed).permutation(len(x_all))[: args.limit]
        x_all, y_all = x_all[pick], y_all[pick]

    x_tr, x_val, y_tr, y_val = train_test_split(
        x_all, y_all, test_size=args.val_split, stratify=y_all, random_state=args.seed
    )
    n_cls = len(classes)
    cw = class_weights(y_tr, n_cls, args.class_weight_power)
    print("Class weights:", {classes[i]: round(w, 2) for i, w in cw.items()})

    aug = make_augmenter()
    autotune = tf.data.AUTOTUNE
    train_ds = (
        tf.data.Dataset.from_tensor_slices((x_tr, keras.utils.to_categorical(y_tr, n_cls).astype("float32")))
        .shuffle(len(x_tr), seed=args.seed, reshuffle_each_iteration=True)
        .batch(args.batch)
        .map(lambda x, y: (tf.clip_by_value(aug(x, training=True), 0.0, 1.0), y), num_parallel_calls=autotune)
        .prefetch(autotune)
    )
    val_ds = (
        tf.data.Dataset.from_tensor_slices((x_val, keras.utils.to_categorical(y_val, n_cls).astype("float32")))
        .batch(256)
        .prefetch(autotune)
    )
    # Per-sample class weights (works with one-hot labels + label smoothing)
    cw_vec = tf.constant([cw[i] for i in range(n_cls)], dtype=tf.float32)
    train_ds = train_ds.map(lambda x, y: (x, y, tf.reduce_sum(y * cw_vec, axis=-1)))

    model = build_model(n_cls, width=args.width)
    model.summary(line_length=100)
    steps = int(np.ceil(len(x_tr) / args.batch)) * args.epochs
    schedule = keras.optimizers.schedules.CosineDecay(args.lr, decay_steps=steps, alpha=0.02, warmup_target=None)
    model.compile(
        optimizer=keras.optimizers.AdamW(learning_rate=schedule, weight_decay=1e-4),
        loss=keras.losses.CategoricalCrossentropy(label_smoothing=0.05),
        metrics=["accuracy"],
    )

    best_path = MODELS_DIR / "emotion_model.keras"
    callbacks = [
        keras.callbacks.ModelCheckpoint(best_path, monitor="val_accuracy", save_best_only=True, verbose=1),
        keras.callbacks.EarlyStopping(monitor="val_accuracy", patience=args.patience, restore_best_weights=True),
        keras.callbacks.CSVLogger(REPORTS_DIR / "training_log.csv"),
    ]
    hist = model.fit(train_ds, validation_data=val_ds, epochs=args.epochs, callbacks=callbacks, verbose=2)

    history = {k: [float(v) for v in vals] for k, vals in hist.history.items()}
    (REPORTS_DIR / "history.json").write_text(json.dumps(history, indent=2))
    plot_curves(history, REPORTS_DIR / "training_curves.png")

    best = keras.models.load_model(best_path)
    val_loss, val_acc = best.evaluate(val_ds, verbose=0)
    onnx_ok = export_onnx(best, MODELS_DIR / "emotion_model.onnx")
    save_meta(
        classes,
        {
            "model_file": "emotion_model.keras",
            "onnx_file": "emotion_model.onnx" if onnx_ok else None,
            "val_accuracy": round(float(val_acc), 4),
            "epochs_trained": len(history["loss"]),
            "trained_on": str(DATASET_DIR.name),
            "train_images": int(len(x_tr)),
            "val_images": int(len(x_val)),
        },
    )
    print(f"\nBest validation accuracy: {val_acc:.4f}")
    print(f"Saved model to {best_path} (ONNX: {onnx_ok}); total time {(time.time() - t0) / 60:.1f} min")
    print("Next: python ml/evaluate.py   (scores the held-out test set)")


if __name__ == "__main__":
    main()
