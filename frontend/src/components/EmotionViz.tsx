import clsx from "clsx";
import { motion } from "framer-motion";
import { EMOTION_META } from "@/utils/emotions";
import { EMOTIONS, type Emotion } from "@/types";

/** Horizontal probability bars for all 7 classes. */
export function EmotionBars({
  probabilities,
  highlight,
  compact = false,
}: {
  probabilities: Partial<Record<Emotion, number>> | null;
  highlight?: Emotion | null;
  compact?: boolean;
}) {
  const sorted = [...EMOTIONS].sort((a, b) => (probabilities?.[b] ?? 0) - (probabilities?.[a] ?? 0));
  return (
    <ul className={clsx("flex flex-col", compact ? "gap-2" : "gap-3")}>
      {sorted.map((e) => {
        const v = probabilities?.[e] ?? 0;
        const meta = EMOTION_META[e];
        const active = highlight === e;
        return (
          <motion.li layout key={e} transition={{ type: "spring", stiffness: 300, damping: 30 }} className="flex items-center gap-3">
            <span className={clsx("w-5 text-center", compact ? "text-sm" : "text-base")} aria-hidden>
              {meta.emoji}
            </span>
            <span className={clsx("w-[68px] shrink-0 text-xs font-medium", active ? "text-white" : "text-slate-400")}>{meta.label}</span>
            <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full"
                style={{ background: `linear-gradient(90deg, ${meta.color}66, ${meta.color})`, boxShadow: active ? `0 0 12px ${meta.color}` : undefined }}
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(0, Math.min(1, v)) * 100}%` }}
                transition={{ type: "spring", stiffness: 120, damping: 22 }}
              />
            </div>
            <span className={clsx("w-11 text-right font-mono text-xs tabular-nums", active ? "text-white" : "text-slate-500")}>
              {(v * 100).toFixed(0)}%
            </span>
          </motion.li>
        );
      })}
    </ul>
  );
}

/** Animated circular confidence gauge. */
export function ConfidenceRing({ value, color, size = 132, label }: { value: number; color: string; size?: number; label?: string }) {
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="8" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(1, value))) }}
          transition={{ type: "spring", stiffness: 90, damping: 20 }}
          style={{ filter: `drop-shadow(0 0 8px ${color})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl font-bold tabular-nums text-white">{Math.round(value * 100)}%</span>
        {label && <span className="text-[10px] uppercase tracking-widest text-slate-400">{label}</span>}
      </div>
    </div>
  );
}

export function EmotionBadge({ emotion, className }: { emotion: Emotion; className?: string }) {
  const m = EMOTION_META[emotion];
  return (
    <span
      className={clsx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold", className)}
      style={{ borderColor: `${m.color}55`, background: `${m.color}18`, color: m.color }}
    >
      <span aria-hidden>{m.emoji}</span>
      {m.label}
    </span>
  );
}
