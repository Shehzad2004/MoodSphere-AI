"""Dashboard analytics computed from the user's real stored analysis records."""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Analysis
from app.schemas import EMOTIONS


def range_start(range_key: str, now: datetime | None = None) -> datetime | None:
    now = now or datetime.now(timezone.utc)
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return {
        "today": today,
        "7d": today - timedelta(days=6),
        "30d": today - timedelta(days=29),
        "all": None,
    }[range_key]


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def compute_analytics(db: Session, user_id: int, range_key: str, tz_offset_minutes: int = 0) -> dict:
    """tz_offset_minutes: browser's offset (JS getTimezoneOffset() * -1) so 'today' matches the user."""
    shift = timedelta(minutes=tz_offset_minutes)
    now_local = datetime.now(timezone.utc) + shift
    start_local = range_start(range_key, now_local)

    all_rows = db.scalars(
        select(Analysis).where(Analysis.user_id == user_id).order_by(Analysis.created_at.asc())
    ).all()
    local = [(_aware(a.created_at) + shift, a) for a in all_rows]
    rows = [(t, a) for t, a in local if start_local is None or t >= start_local]

    today_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    counts = Counter(a.emotion for _, a in rows)
    total = len(rows)
    most = counts.most_common(1)[0][0] if counts else None
    avg_conf = round(sum(a.confidence for _, a in rows) / total, 4) if total else None

    # Daily trend: last N days for the range (7 for today/7d, 30 for 30d, up to 90 for all)
    days = {"today": 7, "7d": 7, "30d": 30}.get(range_key)
    if days is None:
        first = rows[0][0] if rows else today_local
        days = min(90, max(7, (today_local - first.replace(hour=0, minute=0, second=0, microsecond=0)).days + 1))
    daily: dict[str, Counter] = defaultdict(Counter)
    for t, a in local:
        daily[t.date().isoformat()][a.emotion] += 1
    trend = []
    for i in range(days - 1, -1, -1):
        d = (today_local - timedelta(days=i)).date().isoformat()
        c = daily.get(d, Counter())
        trend.append({"date": d, "total": sum(c.values()), **{e: c.get(e, 0) for e in EMOTIONS}})

    # Monthly: last 6 months (always, from all data)
    monthly_counter: dict[str, Counter] = defaultdict(Counter)
    for t, a in local:
        monthly_counter[t.strftime("%Y-%m")][a.emotion] += 1
    months = []
    y, m = today_local.year, today_local.month
    for _ in range(6):
        months.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    monthly = [
        {"month": k, "total": sum(monthly_counter[k].values()), **{e: monthly_counter[k].get(e, 0) for e in EMOTIONS}}
        for k in reversed(months)
    ]

    # Average confidence per emotion
    conf_by = defaultdict(list)
    for _, a in rows:
        conf_by[a.emotion].append(a.confidence)

    return {
        "range": range_key,
        "total_analyses": total,
        "all_time_total": len(all_rows),
        "today_count": sum(1 for t, _ in local if t >= today_local),
        "most_frequent": most,
        "average_confidence": avg_conf,
        "distribution": [
            {
                "emotion": e,
                "count": counts.get(e, 0),
                "percent": round(100 * counts.get(e, 0) / total, 1) if total else 0,
                "avg_confidence": round(sum(conf_by[e]) / len(conf_by[e]), 4) if conf_by[e] else None,
            }
            for e in EMOTIONS
        ],
        "daily_trend": trend,
        "monthly": monthly,
        "recent": [
            {"id": a.id, "emotion": a.emotion, "confidence": a.confidence, "created_at": _aware(a.created_at).isoformat()}
            for _, a in reversed(rows[-8:])
        ],
    }
