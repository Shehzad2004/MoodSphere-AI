import { useCallback, useEffect, useRef, useState } from "react";

export type CameraStatus = "idle" | "requesting" | "active" | "denied" | "unavailable" | "error";

/** Manages webcam access: permission, stream lifecycle and clean shutdown. */
export function useWebcam() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStatus("idle");
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("unavailable");
      setError(
        window.isSecureContext
          ? "Your browser doesn't support camera access."
          : "Camera access needs a secure connection (https or localhost).",
      );
      return false;
    }
    setStatus("requesting");
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
      // If the user unplugs the camera or revokes permission
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        setStatus("error");
        setError("The camera stopped. Reconnect it and start again.");
      });
      setStatus("active");
      return true;
    } catch (e) {
      const err = e as DOMException;
      if (err.name === "NotAllowedError" || err.name === "SecurityError") {
        setStatus("denied");
        setError("Camera permission was denied. Allow camera access in your browser's site settings, then try again.");
      } else if (err.name === "NotFoundError" || err.name === "OverconstrainedError") {
        setStatus("unavailable");
        setError("No camera was found. Connect a webcam and try again.");
      } else if (err.name === "NotReadableError") {
        setStatus("error");
        setError("Your camera is being used by another app. Close it and try again.");
      } else {
        setStatus("error");
        setError(err.message || "Could not start the camera.");
      }
      return false;
    }
  }, []);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  return { videoRef, status, error, start, stop };
}
