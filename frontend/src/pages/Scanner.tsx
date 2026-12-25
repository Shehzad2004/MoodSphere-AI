import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Bot,
  Camera,
  CameraOff,
  CheckCircle2,
  Eye,
  EyeOff,
  Gauge,
  Lightbulb,
  Pause,
  Play,
  RefreshCw,
  ScanFace,
  Server,
  ShieldCheck,
  Users,
  WifiOff,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ConfidenceRing, EmotionBars } from "@/components/EmotionViz";
import { Button, GlassCard } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useMood } from "@/context/MoodContext";
import { useToast } from "@/context/ToastContext";
import { useEmotionScanner, type ScanStatus } from "@/hooks/useEmotionScanner";
import { useFaceLandmarker } from "@/hooks/useFaceLandmarker";
import { useTitle } from "@/hooks/useMisc";
import { useWebcam } from "@/hooks/useWebcam";
import { PageShell } from "@/layouts/MainLayout";
import { api } from "@/services/api";
import type { Health, Prediction } from "@/types";
import { EMOTION_META, pct } from "@/utils/emotions";

const STATUS_TEXT: Record<ScanStatus, { label: string; tone: string }> = {
  idle: { label: "Ready", tone: "text-slate-300" },
  analyzing: { label: "Analysing…", tone: "text-cyan-200" },
  ok: { label: "Live analysis", tone: "text-emerald-300" },
  "no-face": { label: "No face detected", tone: "text-amber-300" },
  "multiple-faces": { label: "Multiple faces", tone: "text-amber-300" },
  "backend-offline": { label: "Server unavailable", tone: "text-rose-300" },
  "model-unavailable": { label: "Model not loaded", tone: "text-rose-300" },
  error: { label: "Processing error", tone: "text-rose-300" },
};

function Corner({ className }: { className: string }) {
  return <span className={clsx("absolute h-6 w-6 border-cyan-300", className)} style={{ filter: "drop-shadow(0 0 6px #22e4ff)" }} />;
}

interface Snapshot {
  image: string;
  prediction: Prediction;
  at: number;
}

export default function Scanner() {
  useTitle("Emotion Scanner");
  const { user } = useAuth();
  const toast = useToast();
  const mood = useMood();
  const cam = useWebcam();
  const tracker = useFaceLandmarker();
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [capturing, setCapturing] = useState(false);

  const getFaceCount = useCallback(
    () => (tracker.status === "ready" ? tracker.metricsRef.current.faces : null),
    [tracker.status, tracker.metricsRef],
  );
  const scanner = useEmotionScanner({ videoRef: cam.videoRef, getFaceCount });

  // Backend + model status
  const checkHealth = useCallback(async () => {
    try {
      setHealth(await api.health());
      setHealthError(null);
    } catch (e) {
      setHealth(null);
      setHealthError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  // Start the browser face tracker once the camera is running
  const { startLoop } = tracker;
  useEffect(() => {
    if (cam.status === "active" && tracker.status === "ready" && cam.videoRef.current) {
      startLoop(cam.videoRef.current);
    }
  }, [cam.status, tracker.status, startLoop, cam.videoRef]);

  // Share live results with Recommendations / Assistant
  useEffect(() => {
    if (scanner.latest) mood.setFromPrediction(scanner.latest);
  }, [scanner.latest]); // eslint-disable-line react-hooks/exhaustive-deps

  const startCamera = async () => {
    tracker.load();
    const ok = await cam.start();
    if (ok) {
      scanner.startScanning();
      checkHealth();
    }
  };

  const stopCamera = () => {
    scanner.pauseScanning();
    tracker.stopLoop(true);
    cam.stop();
  };

  const togglePause = () => {
    if (scanner.scanning) {
      scanner.pauseScanning();
      tracker.stopLoop();
    } else {
      scanner.startScanning();
      if (cam.videoRef.current) tracker.startLoop(cam.videoRef.current);
    }
  };

  const analyzeAgain = () => {
    scanner.reset();
    setSnapshot(null);
    scanner.startScanning();
    if (cam.videoRef.current) tracker.startLoop(cam.videoRef.current);
  };

  const captureSnapshot = async () => {
    const video = cam.videoRef.current;
    if (!video) return;
    setCapturing(true);
    // Thumbnail for this page only — it stays in memory and is never uploaded or saved.
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = Math.round((320 * video.videoHeight) / Math.max(1, video.videoWidth));
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, c.width, c.height);
    }
    const image = c.toDataURL("image/jpeg", 0.8);
    let p: Prediction | null = null;
    for (let i = 0; i < 6 && !p; i++) {
      p = await scanner.analyzeOnce(true);
      if (!p) await new Promise((r) => setTimeout(r, 250));
      if (!p && ["no-face", "multiple-faces", "backend-offline", "model-unavailable"].includes(scanner.status)) break;
    }
    setCapturing(false);
    if (!p) {
      toast.warning("Couldn't capture a result", scanner.message ?? "Make sure exactly one face is visible.");
      return;
    }
    setSnapshot({ image, prediction: p, at: Date.now() });
    mood.setFromPrediction(p);
    if (p.saved) toast.success("Snapshot saved to your history", `${EMOTION_META[p.emotion].label} · ${pct(p.confidence)}`);
    else if (!user) toast.info("Snapshot captured", "Log in to keep a history of your results.");
    else if (!user.save_history) toast.info("Snapshot captured (not saved)", "History is off. Turn it on in Profile → Privacy.");
  };

  const t = tracker.metrics;
  const live = scanner.display;
  const meta = live ? EMOTION_META[live.emotion] : null;
  const camOn = cam.status === "active";

  // Face frame: live MediaPipe box, or the backend's box if the browser tracker isn't available. Mirrored for display.
  const box = useMemo(() => {
    const b = t.box ?? (tracker.status !== "ready" ? scanner.latest?.face_box : null);
    if (!b || !camOn) return null;
    const pad = 0.04;
    return {
      left: `${(1 - b.x - b.width - pad) * 100}%`,
      top: `${(b.y - pad * 1.4) * 100}%`,
      width: `${(b.width + pad * 2) * 100}%`,
      height: `${(b.height + pad * 2.4) * 100}%`,
    };
  }, [t.box, tracker.status, scanner.latest, camOn]);

  const faceStatus =
    !camOn ? "Camera off"
    : tracker.status === "ready" ? (t.faces === 0 ? "No face" : t.faces === 1 ? "1 face detected" : `${t.faces} faces — only one allowed`)
    : scanner.latest ? "Detected by server" : tracker.status === "loading" ? "Loading tracker…" : "Server-side detection";

  return (
    <PageShell>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="chip mb-3 border-cyan-400/25 text-cyan-200">
            <ScanFace className="h-3.5 w-3.5" /> Emotion Scanner
          </span>
          <h1 className="text-3xl font-bold text-white sm:text-4xl">Real-time expression analysis</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            Look at the camera in even lighting. Frames are sent to your MoodSphere server about once a second, analysed in
            memory and immediately discarded.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className={clsx("chip", health?.model.loaded ? "text-emerald-300" : "text-rose-300")}>
            <Server className="h-3.5 w-3.5" />
            {healthError ? "Server offline" : health ? (health.model.loaded ? `Model ready · ${health.face_detector}` : "Model not trained") : "Checking server…"}
          </span>
          <span className="chip">
            <Eye className="h-3.5 w-3.5" />
            {tracker.status === "ready" ? "MediaPipe tracking on" : tracker.status === "loading" ? "Loading MediaPipe…" : tracker.status === "error" ? "Browser tracking off" : "MediaPipe idle"}
          </span>
        </div>
      </div>

      {(healthError || (health && !health.model.loaded)) && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-400/25 bg-rose-500/10 p-4 text-sm text-rose-100">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="flex-1">
            {healthError ? (
              <>
                <b>The backend isn't reachable.</b> Start it with <code className="rounded bg-black/30 px-1.5">uvicorn app.main:app --reload</code> in the
                <code className="mx-1 rounded bg-black/30 px-1.5">backend</code> folder.
              </>
            ) : (
              <>
                <b>Emotion model unavailable.</b> {health?.model.error}
              </>
            )}
          </div>
          <Button size="sm" variant="secondary" onClick={checkHealth} icon={<RefreshCw className="h-3.5 w-3.5" />}>
            Retry
          </Button>
        </motion.div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* ---------- Camera panel ---------- */}
        <GlassCard className="overflow-hidden p-3 sm:p-4">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-ink-900">
            <video
              ref={cam.videoRef}
              playsInline
              muted
              className={clsx("h-full w-full -scale-x-100 object-cover transition-opacity duration-700", camOn ? "opacity-100" : "opacity-0")}
            />

            {camOn && (
              <>
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(3,4,12,0.65))]" />
                <div className="grid-bg pointer-events-none absolute inset-0 opacity-40" />
                {scanner.scanning && (
                  <div className="pointer-events-none absolute inset-x-0 h-24 animate-scan bg-gradient-to-b from-transparent via-cyan-300/15 to-transparent">
                    <div className="absolute inset-x-0 top-1/2 h-px bg-cyan-300/70 shadow-[0_0_12px_#22e4ff]" />
                  </div>
                )}
                <AnimatePresence>
                  {box && (
                    <motion.div
                      key="box"
                      initial={{ opacity: 0, scale: 1.1 }}
                      animate={{ opacity: 1, scale: 1, ...box }}
                      exit={{ opacity: 0 }}
                      transition={{ type: "spring", stiffness: 260, damping: 30, mass: 0.6 }}
                      className="pointer-events-none absolute"
                    >
                      <Corner className="left-0 top-0 rounded-tl-xl border-l-2 border-t-2" />
                      <Corner className="right-0 top-0 rounded-tr-xl border-r-2 border-t-2" />
                      <Corner className="bottom-0 left-0 rounded-bl-xl border-b-2 border-l-2" />
                      <Corner className="bottom-0 right-0 rounded-br-xl border-b-2 border-r-2" />
                      <div className="absolute inset-0 rounded-xl border border-cyan-300/20" />
                      {live && meta && (
                        <motion.div
                          layout
                          className="absolute -top-9 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-md"
                          style={{ borderColor: `${meta.color}80`, background: `${meta.color}26`, color: "#fff" }}
                        >
                          <span aria-hidden>{meta.emoji}</span> {meta.label} · {pct(live.confidence)}
                        </motion.div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full border border-white/10 bg-ink-950/60 px-3 py-1.5 text-xs backdrop-blur-md">
                  <span className={clsx("h-2 w-2 rounded-full", scanner.scanning ? "animate-pulse bg-rose-400 shadow-[0_0_8px_#fb7185]" : "bg-slate-500")} />
                  <span className={STATUS_TEXT[scanner.status].tone}>{scanner.scanning ? STATUS_TEXT[scanner.status].label : "Paused"}</span>
                </div>
                {scanner.message && scanner.status !== "ok" && (
                  <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-xl border border-amber-300/25 bg-ink-950/75 px-3 py-2 text-xs text-amber-100 backdrop-blur-md">
                    {scanner.status === "multiple-faces" ? <Users className="h-4 w-4" /> : scanner.status === "backend-offline" ? <WifiOff className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                    {scanner.message}
                  </div>
                )}
              </>
            )}

            {!camOn && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                {cam.status === "denied" || cam.status === "unavailable" || cam.status === "error" ? (
                  <>
                    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-300">
                      <CameraOff className="h-8 w-8" />
                    </div>
                    <h3 className="text-lg font-semibold text-white">
                      {cam.status === "denied" ? "Camera permission denied" : cam.status === "unavailable" ? "Camera unavailable" : "Camera error"}
                    </h3>
                    <p className="mt-2 max-w-sm text-sm text-slate-400">{cam.error}</p>
                    <Button className="mt-5" onClick={startCamera} icon={<RefreshCw className="h-4 w-4" />}>
                      Try again
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
                      <span className="absolute inset-0 animate-pulse-ring rounded-full border border-cyan-300/40" />
                      <span className="absolute inset-2 animate-spin-slow rounded-full border border-dashed border-violet-400/40" />
                      <ScanFace className="h-10 w-10 text-cyan-300" />
                    </div>
                    <h3 className="text-xl font-semibold text-white">Ready when you are</h3>
                    <p className="mt-2 max-w-sm text-sm text-slate-400">
                      We'll ask for camera permission. Your video stays on this device except for single frames sent to your
                      server for analysis — none are stored.
                    </p>
                    <Button className="mt-6" size="lg" onClick={startCamera} loading={cam.status === "requesting"} icon={<Camera className="h-5 w-5" />}>
                      {cam.status === "requesting" ? "Waiting for permission…" : "Start camera"}
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {!camOn ? (
              <Button onClick={startCamera} loading={cam.status === "requesting"} icon={<Play className="h-4 w-4" />}>
                Start scanning
              </Button>
            ) : (
              <>
                <Button variant={scanner.scanning ? "secondary" : "primary"} onClick={togglePause} icon={scanner.scanning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}>
                  {scanner.scanning ? "Pause scanning" : "Resume scanning"}
                </Button>
                <Button variant="secondary" onClick={captureSnapshot} loading={capturing} icon={<Camera className="h-4 w-4" />}>
                  Capture snapshot
                </Button>
                <Button variant="ghost" onClick={analyzeAgain} icon={<RefreshCw className="h-4 w-4" />}>
                  Analyze again
                </Button>
                <Button variant="danger" className="ml-auto" onClick={stopCamera} icon={<CameraOff className="h-4 w-4" />}>
                  Stop camera
                </Button>
              </>
            )}
          </div>

          {/* Live MediaPipe metrics */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { icon: Users, label: "Face detection", value: faceStatus },
              {
                icon: t.eyeContact ? Eye : EyeOff,
                label: "Eye contact",
                value: tracker.status === "ready" && t.faces ? `${t.eyeContact ? "Yes" : "No"} · ${pct(t.eyeContactPercent)}` : "—",
              },
              { icon: Activity, label: "Blink rate", value: tracker.status === "ready" && t.faces ? `${t.blinkRate}/min` : "—" },
              {
                icon: Gauge,
                label: "Head pose",
                value: tracker.status === "ready" && t.faces ? `${Math.round(t.yaw)}° / ${Math.round(t.pitch)}°` : "—",
              },
            ].map((m) => (
              <div key={m.label} className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
                  <m.icon className="h-3.5 w-3.5" /> {m.label}
                </p>
                <p className="mt-1 truncate text-sm font-medium text-slate-200">{m.value}</p>
              </div>
            ))}
          </div>
          {tracker.error && <p className="mt-3 text-xs text-amber-200/80">{tracker.error}</p>}
        </GlassCard>

        {/* ---------- Result panel ---------- */}
        <div className="flex flex-col gap-6">
          <GlassCard className="overflow-hidden">
            {meta && (
              <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-30 blur-3xl transition-colors duration-700" style={{ background: meta.color }} />
            )}
            <p className="text-xs uppercase tracking-widest text-slate-500">Estimated facial expression</p>
            <div className="mt-4 flex items-center gap-6">
              <ConfidenceRing value={live?.confidence ?? 0} color={meta?.color ?? "#334155"} label="confidence" />
              <div className="min-w-0">
                <AnimatePresence mode="wait">
                  <motion.div key={live?.emotion ?? "none"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                    <p className="text-5xl" aria-hidden>{meta?.emoji ?? "🫥"}</p>
                    <h2 className="mt-2 font-display text-3xl font-bold text-white">{meta?.label ?? "Waiting…"}</h2>
                    <p className="mt-1 text-xs text-slate-400">{meta ? "Possible mood based on your expression" : "Start the camera to begin"}</p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
            <div className="mt-6">
              <EmotionBars probabilities={scanner.smoothed} highlight={live?.emotion} compact />
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-xl bg-white/[0.03] p-2">
                <p className="text-slate-500">Analysis</p>
                <p className={clsx("mt-0.5 font-medium", STATUS_TEXT[scanner.status].tone)}>{STATUS_TEXT[scanner.status].label}</p>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-2">
                <p className="text-slate-500">Latency</p>
                <p className="mt-0.5 font-medium text-slate-200">{scanner.latencyMs != null ? `${scanner.latencyMs} ms` : "—"}</p>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-2">
                <p className="text-slate-500">Frames</p>
                <p className="mt-0.5 font-medium text-slate-200">{scanner.requests}</p>
              </div>
            </div>
            <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300/70" />
              Facial expressions are imperfect indicators of emotion. Treat this as an estimate, not a psychological assessment.
            </p>
          </GlassCard>

          <AnimatePresence>
            {snapshot && (
              <GlassCard initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="p-4">
                <div className="flex gap-4">
                  <img src={snapshot.image} alt="Captured snapshot" className="h-24 w-32 rounded-xl border border-white/10 object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] uppercase tracking-widest text-slate-500">Snapshot result</p>
                    <p className="mt-1 font-display text-xl font-bold text-white">
                      {EMOTION_META[snapshot.prediction.emotion].emoji} {EMOTION_META[snapshot.prediction.emotion].label}
                      <span className="ml-2 text-sm font-medium text-slate-400">{pct(snapshot.prediction.confidence)}</span>
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                      {snapshot.prediction.saved ? <><CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> Saved to history</> : "Not saved (image is never stored)"}
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Button size="sm" to={`/recommendations?emotion=${snapshot.prediction.emotion}`} icon={<Lightbulb className="h-4 w-4" />}>
                    Recommendations
                  </Button>
                  <Button size="sm" variant="secondary" to="/assistant" icon={<Bot className="h-4 w-4" />}>
                    Ask assistant
                  </Button>
                </div>
              </GlassCard>
            )}
          </AnimatePresence>

          {!snapshot && (
            <GlassCard className="p-5">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Lightbulb className="h-4 w-4 text-amber-300" /> Tips for accurate results
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-400">
                <li>• Face the camera with your whole face visible and evenly lit.</li>
                <li>• Keep only one person in view.</li>
                <li>• Hold an expression for a second — results are smoothed over time.</li>
                <li>
                  • {user ? (user.save_history ? "Use Capture snapshot to save a result to your history." : <>History is off. <Link className="text-cyan-300 underline" to="/profile">Turn it on</Link> to save snapshots.</>) : <><Link className="text-cyan-300 underline" to="/login">Log in</Link> to save snapshots to your history.</>}
                </li>
              </ul>
              {live && (
                <Button size="sm" variant="secondary" className="mt-4 w-full" to={`/recommendations?emotion=${live.emotion}`}>
                  See recommendations for "{EMOTION_META[live.emotion].label}"
                </Button>
              )}
            </GlassCard>
          )}
        </div>
      </div>
    </PageShell>
  );
}
