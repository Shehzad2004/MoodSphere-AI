import type {
  Analytics,
  ChatResponse,
  Emotion,
  Health,
  HistoryResponse,
  ModelCard,
  Prediction,
  RangeKey,
  Recommendations,
  TokenResponse,
  User,
} from "@/types";

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const TOKEN_KEY = "moodsphere.token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Error carrying the HTTP status and the backend's machine-readable code (e.g. NO_FACE). */
export class ApiError extends Error {
  status: number;
  code: string;
  data: unknown;
  constructor(status: number, code: string, message: string, data?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn);

async function request<T>(path: string, init: RequestInit & { auth?: boolean; timeoutMs?: number } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = tokenStore.get();
  if (token && init.auth !== false) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 20000);
  if (init.signal) init.signal.addEventListener("abort", () => controller.abort());

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers, signal: controller.signal });
  } catch (e) {
    clearTimeout(timer);
    if ((e as Error).name === "AbortError" && init.signal?.aborted) throw e;
    throw new ApiError(0, "NETWORK", "Can't reach the MoodSphere server. Is the backend running?");
  }
  clearTimeout(timer);

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    // Vite dev proxy returns 502/504 when the backend is down
    if ((res.status === 502 || res.status === 504) && !data?.detail) {
      throw new ApiError(0, "NETWORK", "Can't reach the MoodSphere server. Is the backend running?");
    }
    const detail = data?.detail;
    const code = typeof detail === "object" && detail?.code ? detail.code : `HTTP_${res.status}`;
    const message =
      typeof detail === "string" ? detail : detail?.message ?? `Request failed (${res.status})`;
    if (res.status === 401 && token && onUnauthorized) onUnauthorized();
    throw new ApiError(res.status, code, message, detail);
  }
  return data as T;
}

export const api = {
  // ---- health ----
  health: () => request<Health>("/api/health", { timeoutMs: 6000 }),
  modelCard: () => request<ModelCard>("/api/model"),

  // ---- auth ----
  register: (body: { name: string; email: string; password: string; save_history: boolean }) =>
    request<TokenResponse>("/api/auth/register", { method: "POST", body: JSON.stringify(body), auth: false }),
  login: (body: { email: string; password: string }) =>
    request<TokenResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(body), auth: false }),
  logout: () => request<{ message: string }>("/api/auth/logout", { method: "POST" }),
  profile: () => request<User>("/api/auth/profile"),
  updateProfile: (body: Partial<Pick<User, "name" | "email" | "save_history">>) =>
    request<User>("/api/auth/profile", { method: "PUT", body: JSON.stringify(body) }),
  uploadAvatar: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<User>("/api/auth/avatar", { method: "POST", body: fd });
  },
  removeAvatar: () => request<User>("/api/auth/avatar", { method: "DELETE" }),
  changePassword: (current_password: string, new_password: string) =>
    request<{ message: string }>("/api/auth/password", {
      method: "PUT",
      body: JSON.stringify({ current_password, new_password }),
    }),
  forgotPassword: (email: string) =>
    request<{ message: string; dev_reset_url: string | null }>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
      auth: false,
    }),
  resetPassword: (token: string, new_password: string) =>
    request<{ message: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, new_password }),
      auth: false,
    }),
  deleteAccount: (password: string) =>
    request<{ message: string }>("/api/auth/account", { method: "DELETE", body: JSON.stringify({ password }) }),

  // ---- emotion ----
  predict: (frame: Blob, save = false, signal?: AbortSignal) => {
    const fd = new FormData();
    fd.append("image", frame, "frame.jpg");
    fd.append("save", String(save));
    return request<Prediction>("/api/emotion/predict", { method: "POST", body: fd, signal, timeoutMs: 15000 });
  },
  history: (params: { emotion?: Emotion | ""; range?: RangeKey; limit?: number; offset?: number }) => {
    const q = new URLSearchParams();
    if (params.emotion) q.set("emotion", params.emotion);
    if (params.range) q.set("range", params.range);
    q.set("limit", String(params.limit ?? 20));
    q.set("offset", String(params.offset ?? 0));
    return request<HistoryResponse>(`/api/emotion/history?${q}`);
  },
  deleteRecord: (id: number) => request<void>(`/api/emotion/history/${id}`, { method: "DELETE" }),
  clearHistory: () => request<{ deleted: number }>("/api/emotion/history", { method: "DELETE" }),

  // ---- recommendations / analytics / assistant ----
  recommendations: (emotion: Emotion, seed?: number) =>
    request<Recommendations>(`/api/recommendations/${emotion}${seed != null ? `?seed=${seed}` : ""}`),
  analytics: (range: RangeKey) =>
    request<Analytics>(`/api/dashboard/analytics?range=${range}&tz_offset=${-new Date().getTimezoneOffset()}`),
  chat: (body: { message: string; history: { role: string; content: string }[]; current_emotion?: Emotion | null }) =>
    request<ChatResponse>("/api/assistant/chat", { method: "POST", body: JSON.stringify(body), timeoutMs: 40000 }),
};
