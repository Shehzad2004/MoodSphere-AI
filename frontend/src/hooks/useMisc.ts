import { useEffect, useState } from "react";

/** True if the browser can create a WebGL context (3D scenes fall back to CSS when it can't). */
export function useWebGLSupport() {
  const [supported] = useState(() => {
    try {
      const c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch {
      return false;
    }
  });
  return supported;
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return matches;
}

export const useReducedMotion = () => useMediaQuery("(prefers-reduced-motion: reduce)");
export const useIsMobile = () => useMediaQuery("(max-width: 768px)");

/** Document title helper. */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · MoodSphere AI`;
  }, [title]);
}
