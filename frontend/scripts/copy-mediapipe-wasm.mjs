// Copies MediaPipe's WebAssembly files into public/ so the app does not depend on a CDN for them.
import { cpSync, existsSync, mkdirSync } from "node:fs";
const src = "node_modules/@mediapipe/tasks-vision/wasm";
const dest = "public/mediapipe/wasm";
if (existsSync(src)) {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
  console.log("[moodsphere] MediaPipe wasm copied to", dest);
} else {
  console.warn("[moodsphere] MediaPipe wasm not found; the app will load it from the CDN instead.");
}
