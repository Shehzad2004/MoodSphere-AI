import { useCallback, useEffect, useRef, useState } from "react";
import type { FaceLandmarker, FaceLandmarkerResult } from "@mediapipe/tasks-vision";

/**
 * Live, in-browser face tracking with MediaPipe Face Landmarker.
 * Provides: face count, face box, eye contact (gaze + head pose), blink rate and head angles.
 * This runs entirely in the browser — frames are not uploaded for this part.
 */
export type TrackerStatus = "idle" | "loading" | "ready" | "error";

export interface FaceMetrics {
  faces: number;
  box: { x: number; y: number; width: number; height: number } | null; // normalised, NOT mirrored
  eyeContact: boolean;
  eyeContactScore: number; // 0..1
  eyeContactPercent: number; // share of recent frames with eye contact
  blinkRate: number; // blinks per minute (rolling)
  eyesOpen: number; // 0..1
  yaw: number; // degrees, + = turned to the user's left
  pitch: number; // degrees, + = looking up
  smile: number; // 0..1 (blendshape, for the live meter only)
  fps: number;
}

const WASM_LOCAL = "/mediapipe/wasm";
const WASM_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

const EMPTY: FaceMetrics = {
  faces: 0,
  box: null,
  eyeContact: false,
  eyeContactScore: 0,
  eyeContactPercent: 0,
  blinkRate: 0,
  eyesOpen: 1,
  yaw: 0,
  pitch: 0,
  smile: 0,
  fps: 0,
};

function blend(result: FaceLandmarkerResult, name: string) {
  const cats = result.faceBlendshapes?.[0]?.categories;
  return cats?.find((c) => c.categoryName === name)?.score ?? 0;
}

export function useFaceLandmarker() {
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const [status, setStatus] = useState<TrackerStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<FaceMetrics>(EMPTY);
  const metricsRef = useRef<FaceMetrics>(EMPTY);

  const rafRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  const lastVideoTime = useRef(-1);
  const blinkTimes = useRef<number[]>([]);
  const eyesClosed = useRef(false);
  const contactHistory = useRef<boolean[]>([]);
  const lastUiUpdate = useRef(0);
  const frameTimes = useRef<number[]>([]);

  const load = useCallback(async () => {
    if (landmarkerRef.current || status === "loading") return;
    setStatus("loading");
    setError(null);
    try {
      const vision = await import("@mediapipe/tasks-vision");
      let fileset;
      try {
        fileset = await vision.FilesetResolver.forVisionTasks(WASM_LOCAL);
      } catch {
        fileset = await vision.FilesetResolver.forVisionTasks(WASM_CDN);
      }
      const opts = (delegate: "GPU" | "CPU") => ({
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: "VIDEO" as const,
        numFaces: 3,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      });
      try {
        landmarkerRef.current = await vision.FaceLandmarker.createFromOptions(fileset, opts("GPU"));
      } catch {
        landmarkerRef.current = await vision.FaceLandmarker.createFromOptions(fileset, opts("CPU"));
      }
      setStatus("ready");
    } catch (e) {
      console.warn("MediaPipe Face Landmarker failed to load", e);
      setStatus("error");
      setError("Live face tracking couldn't load (offline?). Emotion analysis still works via the server.");
    }
  }, [status]);

  const process = useCallback((result: FaceLandmarkerResult, now: number) => {
    const faces = result.faceLandmarks?.length ?? 0;
    let box: FaceMetrics["box"] = null;
    let eyeContactScore = 0;
    let yaw = 0;
    let pitch = 0;
    let eyesOpen = 1;
    let smile = 0;

    if (faces > 0) {
      const lm = result.faceLandmarks[0];
      let minX = 1, minY = 1, maxX = 0, maxY = 0;
      for (const p of lm) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      box = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };

      // Head pose from the facial transformation matrix (column-major 4x4)
      const m = result.facialTransformationMatrixes?.[0]?.data;
      if (m) {
        yaw = (Math.atan2(-m[2], Math.hypot(m[6], m[10])) * 180) / Math.PI;
        pitch = (Math.atan2(m[6], m[10]) * 180) / Math.PI;
      }

      // Gaze: how far the eyes look away from centre (blendshapes 0..1)
      const look = Math.max(
        blend(result, "eyeLookOutLeft"),
        blend(result, "eyeLookOutRight"),
        blend(result, "eyeLookInLeft"),
        blend(result, "eyeLookInRight"),
        blend(result, "eyeLookUpLeft"),
        blend(result, "eyeLookUpRight"),
        blend(result, "eyeLookDownLeft"),
        blend(result, "eyeLookDownRight"),
      );
      const blink = (blend(result, "eyeBlinkLeft") + blend(result, "eyeBlinkRight")) / 2;
      eyesOpen = 1 - blink;
      smile = (blend(result, "mouthSmileLeft") + blend(result, "mouthSmileRight")) / 2;

      const headScore = Math.max(0, 1 - Math.max(Math.abs(yaw) / 25, Math.abs(pitch) / 22));
      const gazeScore = Math.max(0, 1 - look / 0.55);
      eyeContactScore = blink > 0.5 ? 0 : Math.min(1, headScore * 0.55 + gazeScore * 0.45);

      // Blink detection with hysteresis
      if (!eyesClosed.current && blink > 0.55) {
        eyesClosed.current = true;
      } else if (eyesClosed.current && blink < 0.35) {
        eyesClosed.current = false;
        blinkTimes.current.push(now);
      }
    }
    blinkTimes.current = blinkTimes.current.filter((t) => now - t < 60000);
    const eyeContact = eyeContactScore >= 0.6;
    contactHistory.current.push(eyeContact);
    if (contactHistory.current.length > 150) contactHistory.current.shift();

    frameTimes.current.push(now);
    frameTimes.current = frameTimes.current.filter((t) => now - t < 1000);

    // Elapsed tracking time (max 60s) to scale blinks/min sensibly in the first minute
    const first = blinkTimes.current[0] ?? now;
    const windowSec = Math.max(20, Math.min(60, (now - first) / 1000 + 10));

    const next: FaceMetrics = {
      faces,
      box,
      eyeContact,
      eyeContactScore,
      eyeContactPercent:
        contactHistory.current.filter(Boolean).length / Math.max(1, contactHistory.current.length),
      blinkRate: Math.round((blinkTimes.current.length * 60) / windowSec),
      eyesOpen,
      yaw,
      pitch,
      smile,
      fps: frameTimes.current.length,
    };
    metricsRef.current = next;
    // Throttle React updates to ~12 fps to keep the UI smooth
    if (now - lastUiUpdate.current > 80) {
      lastUiUpdate.current = now;
      setMetrics(next);
    }
  }, []);

  const startLoop = useCallback(
    (video: HTMLVideoElement) => {
      if (!landmarkerRef.current || runningRef.current) return;
      runningRef.current = true;
      const tick = () => {
        if (!runningRef.current) return;
        const lmk = landmarkerRef.current;
        if (lmk && video.readyState >= 2 && video.currentTime !== lastVideoTime.current) {
          lastVideoTime.current = video.currentTime;
          const now = performance.now();
          try {
            process(lmk.detectForVideo(video, now), now);
          } catch (e) {
            console.warn("Face tracking frame failed", e);
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [process],
  );

  const stopLoop = useCallback((reset = false) => {
    runningRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (reset) {
      blinkTimes.current = [];
      contactHistory.current = [];
      metricsRef.current = EMPTY;
      setMetrics(EMPTY);
    }
  }, []);

  useEffect(
    () => () => {
      runningRef.current = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    },
    [],
  );

  return { status, error, metrics, metricsRef, load, startLoop, stopLoop };
}
