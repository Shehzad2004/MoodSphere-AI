"""Structured, emotion-specific recommendations loaded from app/data/recommendations.json."""
from __future__ import annotations

import json
import random
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote_plus

DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "recommendations.json"
CATEGORY_ORDER = ("music", "activities", "wellness", "productivity", "motivation")


@lru_cache
def _load() -> dict:
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


def available_emotions() -> list[str]:
    return [k for k in _load() if not k.startswith("_")]


def get_recommendations(emotion: str, shuffle_seed: int | None = None) -> dict | None:
    data = _load()
    entry = data.get(emotion)
    if entry is None or emotion.startswith("_"):
        return None
    rng = random.Random(shuffle_seed) if shuffle_seed is not None else None
    categories = {}
    for cat in CATEGORY_ORDER:
        items = list(entry["categories"].get(cat, []))
        if rng:
            rng.shuffle(items)
        if cat == "music":
            items = [
                {
                    **it,
                    "links": {
                        "youtube": f"https://www.youtube.com/results?search_query={quote_plus(it['query'])}",
                        "spotify": f"https://open.spotify.com/search/{quote_plus(it['query'])}",
                    },
                }
                for it in items
            ]
        categories[cat] = items
    return {
        "emotion": emotion,
        "label": entry["label"],
        "headline": entry["headline"],
        "summary": entry["summary"],
        "categories": categories,
        "disclaimer": data["_disclaimer"],
    }


def short_summary(emotion: str) -> str | None:
    rec = get_recommendations(emotion)
    if not rec:
        return None
    acts = [a["title"] for a in rec["categories"]["activities"][:2]]
    return f"{rec['headline']}. Try: {', '.join(acts)}."[:300]
