import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ApiError, api } from "@/services/api";
import { EMOTIONS, type Emotion, type Prediction } from "@/types";

export type ScanStatus =
  | "idle"
  | "analyzing"
  | "ok"
  | "no-face"
  | "multiple-faces"
  | "backend-offline"
  | "model-unavailable"
  | "error";

interface Options {
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Live face count from the in-browser tracker, or null if the tracker isn't available. */
  getFaceCount: () => number | null;
  intervalMs?: number;
}

const SMOOTHING = 0.45; // exponential moving average weight for new predictions

/** Captures the current video frame as a JPEG (max 640px wide). The image only lives in memory. */
export async function captureFrame(video: HTMLVideoElement, maxWidth = 640, quality = 0.85): Promise<Blob | null> {
  if (!video.videoWidth) return null;
  const scale = Math.min(1, maxWidth / video.videoWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", quality));
}

export function useEmotionScanner({ videoRef, getFaceCount, intervalMs = 900 }: Options) {
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState<ScanStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [latest, setLatest] = useState<Prediction | null>(null);
  const [smoothed, setSmoothed] = useState<Record<Emotion, number> | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [requests, setRequests] = useState(0);

  const inFlight = useRef(false);
  const scanningRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const backoffUntil = useRef(0);

  const applyPrediction = useCallback((p: Prediction) => {
    setLatest(p);
    setSmoothed((prev) => {
      if (!prev) return { ...p.probabilities };
      const next = {} as Record<Emotion, number>;
      for (const e of EMOTIONS) next[e] = prev[e] * (1 - SMOOTHING) + (p.probabilities[e] ?? 0) * SMOOTHING;
      return next;
    });
  }, []);

  const handleError = useCallback((e: unknown) => {
    if ((e as Error).name === "AbortError") return;
    if (e instanceof ApiError) {
      switch (e.code) {
        case "NO_FACE":
          setStatus("no-face");
          setMessage(e.message);
          return;
        case "MULTIPLE_FACES":
          setStatus("multiple-faces");
          setMessage(e.message);
          return;
        case "NETWORK":
          setStatus("backend-offline");
          setMessage(e.message);
          backoffUntil.current = Date.now() + 4000;
          return;
        case "MODEL_UNAVAILABLE":
          setStatus("model-unavailable");
          setMessage(e.message);
          backoffUntil.current = Date.now() + 10000;
          return;
        default:
          setStatus("error");
          setMessage(e.message);
          backoffUntil.current = Date.now() + 2000;
          return;
      }
    }
    setStatus("error");
    setMessage("Image processing failed. Please try again.");
  }, []);

  /** Run one analysis now. Returns the prediction (and saves it if `save` and allowed by the backend). */
  const analyzeOnce = useCallback(
    async (save = false): Promise<Prediction | null> => {
      const video = videoRef.current;
      if (!video || inFlight.current) return null;
      const faces = getFaceCount();
      if (faces === 0) {
        setStatus("no-face");
        setMessage("No face detected. Look at the camera in good lighting.");
        return null;
      }
      if (faces != null && faces > 1) {
        setStatus("multiple-faces");
        setMessage(`${faces} faces in view. Please make sure only one person is visible.`);
        return null;
      }
      const blob = await captureFrame(video);
      if (!blob) return null;
      inFlight.current = true;
      abortRef.current = new AbortController();
      const t0 = performance.now();
      try {
        const p = await api.predict(blob, save, abortRef.current.signal);
        setLatencyMs(Math.round(performance.now() - t0));
        setRequests((n) => n + 1);
        applyPrediction(p);
        setStatus("ok");
        setMessage(null);
        return p;
      } catch (e) {
        handleError(e);
        return null;
      } finally {
        inFlight.current = false;
      }
    },
    [videoRef, getFaceCount, applyPrediction, handleError],
  );

  // Keep a ref to the latest analyzeOnce so the timer loop never uses a stale closure
  const analyzeRef = useRef(analyzeOnce);
  analyzeRef.current = analyzeOnce;

  const loop = useCallback(async () => {
    if (!scanningRef.current) return;
    // Controlled interval + no overlapping requests + pause while the tab is hidden
    if (Date.now() >= backoffUntil.current && !inFlight.current && document.visibilityState === "visible") {
      await analyzeRef.current(false);
    }
    if (scanningRef.current) timerRef.current = window.setTimeout(loop, intervalMs);
  }, [intervalMs]);

  const startScanning = useCallback(() => {
    if (scanningRef.current) return;
    scanningRef.current = true;
    setScanning(true);
    setStatus("analyzing");
    backoffUntil.current = 0;
    timerRef.current = window.setTimeout(loop, 250);
  }, [loop]);

  const pauseScanning = useCallback(() => {
    scanningRef.current = false;
    setScanning(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    abortRef.current?.abort();
    inFlight.current = false;
  }, []);

  const reset = useCallback(() => {
    pauseScanning();
    setLatest(null);
    setSmoothed(null);
    setStatus("idle");
    setMessage(null);
    setLatencyMs(null);
  }, [pauseScanning]);

  useEffect(
    () => () => {
      scanningRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      abortRef.current?.abort();
    },
    [],
  );

  // Most likely emotion from the smoothed distribution (what the UI displays while scanning)
  let display: { emotion: Emotion; confidence: number } | null = null;
  if (smoothed) {
    const [emotion, confidence] = (Object.entries(smoothed) as [Emotion, number][]).sort((a, b) => b[1] - a[1])[0];
    display = { emotion, confidence };
  }

  return {
    scanning,
    status,
    message,
    latest,
    smoothed,
    display,
    latencyMs,
    requests,
    startScanning,
    pauseScanning,
    analyzeOnce,
    reset,
  };
}
