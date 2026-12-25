import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Emotion, Prediction } from "@/types";

/** Holds the latest classifier result so Recommendations and the Assistant can use it. */
interface LatestMood {
  emotion: Emotion;
  confidence: number;
  probabilities: Record<Emotion, number>;
  at: number;
}

interface MoodState {
  latest: LatestMood | null;
  setFromPrediction: (p: Prediction) => void;
  clear: () => void;
}

const KEY = "moodsphere.latestMood";
const MoodContext = createContext<MoodState | null>(null);

function load(): LatestMood | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LatestMood) : null;
  } catch {
    return null;
  }
}

export function MoodProvider({ children }: { children: ReactNode }) {
  const [latest, setLatest] = useState<LatestMood | null>(load);

  const setFromPrediction = useCallback((p: Prediction) => {
    const v: LatestMood = { emotion: p.emotion, confidence: p.confidence, probabilities: p.probabilities, at: Date.now() };
    setLatest(v);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  }, []);

  const clear = useCallback(() => {
    setLatest(null);
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(() => ({ latest, setFromPrediction, clear }), [latest, setFromPrediction, clear]);
  return <MoodContext.Provider value={value}>{children}</MoodContext.Provider>;
}

export function useMood() {
  const ctx = useContext(MoodContext);
  if (!ctx) throw new Error("useMood must be used inside MoodProvider");
  return ctx;
}
