import { Canvas } from "@react-three/fiber";
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { useReducedMotion, useWebGLSupport } from "@/hooks/useMisc";

/** Pure-CSS fallback when WebGL is unavailable or the 3D scene fails. */
export function SceneFallback({ className }: { className?: string }) {
  return (
    <div className={clsx("relative flex items-center justify-center overflow-hidden", className)} aria-hidden>
      <div className="absolute h-[70%] aspect-square animate-spin-slow rounded-full border border-dashed border-cyan-300/30" />
      <div className="absolute h-[55%] aspect-square rounded-full bg-[radial-gradient(circle_at_35%_30%,#67e8f9_0%,#6d7bff_35%,#7c3aed_60%,transparent_72%)] opacity-80 blur-[2px] animate-float" />
      <div className="absolute h-[80%] aspect-square rounded-full bg-violet-500/10 blur-3xl" />
    </div>
  );
}

class SceneErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn("3D scene failed, showing fallback", err);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * Performance-aware R3F canvas:
 *  - falls back to CSS when WebGL is missing or the scene throws
 *  - stops rendering when scrolled off-screen (IntersectionObserver)
 *  - caps device pixel ratio
 */
export function SceneCanvas({
  children,
  className,
  camera = { position: [0, 0, 4.4] as [number, number, number], fov: 40 },
}: {
  children: ReactNode;
  className?: string;
  camera?: { position: [number, number, number]; fov: number };
}) {
  const webgl = useWebGLSupport();
  const reduced = useReducedMotion();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.01 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const fallback = <SceneFallback className={clsx("h-full w-full", className)} />;
  if (!webgl) return fallback;

  return (
    <div ref={wrapRef} className={clsx("h-full w-full", className)}>
      <SceneErrorBoundary fallback={fallback}>
        <Canvas
          dpr={[1, 1.75]}
          camera={camera}
          frameloop={visible ? (reduced ? "demand" : "always") : "never"}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          style={{ background: "transparent" }}
        >
          <Suspense fallback={null}>{children}</Suspense>
        </Canvas>
      </SceneErrorBoundary>
    </div>
  );
}
