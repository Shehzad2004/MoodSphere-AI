"""Inspect the facial-emotion dataset before training.

Reports: folder layout, splits, classes, image counts per class, class
imbalance, image sizes, colour modes and unreadable files.

Usage:
    python ml/inspect_dataset.py                    # uses ml/dataset
    python ml/inspect_dataset.py --data path/to/dir # custom location
    python ml/inspect_dataset.py --json report.json # also save a JSON report
"""
from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

from PIL import Image

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
DEFAULT_DATA = Path(__file__).resolve().parent / "dataset"


def list_images(folder: Path) -> list[Path]:
    return sorted(p for p in folder.rglob("*") if p.suffix.lower() in IMAGE_EXTS)


def inspect_split(split_dir: Path, sample_per_class: int = 300) -> dict:
    classes = sorted(d.name for d in split_dir.iterdir() if d.is_dir())
    counts: dict[str, int] = {}
    sizes: Counter = Counter()
    modes: Counter = Counter()
    unreadable: list[str] = []
    for cls in classes:
        files = list_images(split_dir / cls)
        counts[cls] = len(files)
        # Read a sample of images per class (all of them is slow and unnecessary)
        step = max(1, len(files) // sample_per_class)
        for f in files[::step]:
            try:
                with Image.open(f) as im:
                    sizes[im.size] += 1
                    modes[im.mode] += 1
            except Exception:  # noqa: BLE001
                unreadable.append(str(f))
    total = sum(counts.values())
    largest = max(counts.values()) if counts else 0
    smallest = min(counts.values()) if counts else 0
    return {
        "classes": classes,
        "counts": counts,
        "total": total,
        "percent": {c: round(100 * n / total, 2) for c, n in counts.items()} if total else {},
        "imbalance_ratio": round(largest / smallest, 2) if smallest else None,
        "image_sizes": {f"{w}x{h}": n for (w, h), n in sizes.most_common()},
        "color_modes": dict(modes),
        "unreadable_files": unreadable,
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", type=Path, default=DEFAULT_DATA)
    ap.add_argument("--json", type=Path, default=None)
    args = ap.parse_args()

    root: Path = args.data
    if not root.exists():
        raise SystemExit(f"Dataset folder not found: {root}\nPlace your dataset there (train/ and test/ folders).")

    subdirs = sorted(d for d in root.iterdir() if d.is_dir())
    split_names = [d.name for d in subdirs if d.name.lower() in {"train", "test", "val", "validation"}]
    report: dict = {"root": str(root), "format": None, "splits": {}}

    if split_names:
        report["format"] = "image folders: <split>/<class>/<image>"
        for s in split_names:
            report["splits"][s] = inspect_split(root / s)
    else:
        report["format"] = "image folders: <class>/<image> (no predefined split)"
        report["splits"]["all"] = inspect_split(root)

    # Consistency check between splits
    class_sets = {s: set(v["classes"]) for s, v in report["splits"].items()}
    all_classes = sorted(set().union(*class_sets.values())) if class_sets else []
    report["all_classes"] = all_classes
    report["classes_consistent"] = all(cs == set(all_classes) for cs in class_sets.values())

    # Pretty print
    print(f"\nDataset root : {root}")
    print(f"Format       : {report['format']}")
    print(f"Classes ({len(all_classes)}) : {', '.join(all_classes)}")
    print(f"Consistent class folders across splits: {report['classes_consistent']}")
    for s, info in report["splits"].items():
        print(f"\n== {s} split: {info['total']} images ==")
        width = max(len(c) for c in info["classes"]) if info["classes"] else 8
        for c in info["classes"]:
            n = info["counts"][c]
            bar = "#" * int(40 * n / max(info["counts"].values()))
            print(f"  {c:<{width}} {n:>6}  ({info['percent'][c]:>5}%)  {bar}")
        print(f"  Imbalance ratio (largest/smallest class): {info['imbalance_ratio']}")
        print(f"  Image sizes (sampled): {info['image_sizes']}")
        print(f"  Colour modes (sampled): {info['color_modes']}  (L = grayscale, RGB = colour)")
        if info["unreadable_files"]:
            print(f"  WARNING: {len(info['unreadable_files'])} unreadable files, e.g. {info['unreadable_files'][:3]}")

    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps(report, indent=2))
        print(f"\nSaved JSON report to {args.json}")


if __name__ == "__main__":
    main()
