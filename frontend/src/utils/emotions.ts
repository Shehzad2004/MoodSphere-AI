import type { Emotion } from "@/types";

export interface EmotionMeta {
  label: string;
  emoji: string;
  color: string; // hex, used by charts & 3D
  gradient: string; // tailwind classes
  description: string;
}

export const EMOTION_META: Record<Emotion, EmotionMeta> = {
  happy: {
    label: "Happy",
    emoji: "😊",
    color: "#facc15",
    gradient: "from-amber-300 via-yellow-400 to-orange-400",
    description: "Raised cheeks and upturned lip corners — a smile.",
  },
  sad: {
    label: "Sad",
    emoji: "😢",
    color: "#60a5fa",
    gradient: "from-sky-400 via-blue-500 to-indigo-500",
    description: "Lowered lip corners and raised inner brows.",
  },
  angry: {
    label: "Angry",
    emoji: "😠",
    color: "#f43f5e",
    gradient: "from-rose-500 via-red-500 to-orange-500",
    description: "Lowered, drawn-together brows and tight lips.",
  },
  fear: {
    label: "Fear",
    emoji: "😨",
    color: "#a78bfa",
    gradient: "from-violet-400 via-purple-500 to-fuchsia-500",
    description: "Raised brows, widened eyes and stretched lips.",
  },
  surprise: {
    label: "Surprise",
    emoji: "😮",
    color: "#22e4ff",
    gradient: "from-cyan-300 via-cyan-400 to-teal-400",
    description: "Raised brows, wide eyes and an open mouth.",
  },
  disgust: {
    label: "Disgust",
    emoji: "🤢",
    color: "#4ade80",
    gradient: "from-lime-400 via-green-500 to-emerald-500",
    description: "Wrinkled nose and a raised upper lip.",
  },
  neutral: {
    label: "Neutral",
    emoji: "😐",
    color: "#94a3b8",
    gradient: "from-slate-300 via-slate-400 to-slate-500",
    description: "Relaxed face without a strong expression.",
  },
};

export const emotionLabel = (e: Emotion | string | null | undefined) =>
  e && e in EMOTION_META ? EMOTION_META[e as Emotion].label : "—";

export const pct = (v: number | null | undefined, digits = 0) =>
  v == null ? "—" : `${(v * 100).toFixed(digits)}%`;

export function formatDateTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
}
