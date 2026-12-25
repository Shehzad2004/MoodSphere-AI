export const EMOTIONS = ["angry", "disgust", "fear", "happy", "neutral", "sad", "surprise"] as const;
export type Emotion = (typeof EMOTIONS)[number];
export type RangeKey = "today" | "7d" | "30d" | "all";

export interface User {
  id: number;
  name: string;
  email: string;
  avatar_url: string | null;
  save_history: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Prediction {
  emotion: Emotion;
  confidence: number;
  probabilities: Record<Emotion, number>;
  face_box: FaceBox;
  faces_detected: number;
  detector: string;
  inference_ms: number;
  saved: boolean;
  record_id: number | null;
  disclaimer: string;
}

export interface AnalysisRecord {
  id: number;
  emotion: Emotion;
  confidence: number;
  probabilities: Record<Emotion, number>;
  recommendation_summary: string | null;
  created_at: string;
}

export interface HistoryResponse {
  items: AnalysisRecord[];
  total: number;
}

export interface RecItem {
  title: string;
  description: string;
  duration?: string;
  query?: string;
  links?: { youtube: string; spotify: string };
}

export interface Recommendations {
  emotion: Emotion;
  label: string;
  headline: string;
  summary: string;
  disclaimer: string;
  categories: {
    music: RecItem[];
    activities: RecItem[];
    wellness: RecItem[];
    productivity: RecItem[];
    motivation: string[];
  };
}

export interface Analytics {
  range: RangeKey;
  total_analyses: number;
  all_time_total: number;
  today_count: number;
  most_frequent: Emotion | null;
  average_confidence: number | null;
  distribution: { emotion: Emotion; count: number; percent: number; avg_confidence: number | null }[];
  daily_trend: ({ date: string; total: number } & Record<Emotion, number>)[];
  monthly: ({ month: string; total: number } & Record<Emotion, number>)[];
  recent: { id: number; emotion: Emotion; confidence: number; created_at: string }[];
}

export interface ModelCard {
  loaded: boolean;
  error?: string;
  engine?: string;
  classes?: string[];
  input_size?: number;
  val_accuracy?: number | null;
  test_accuracy?: number | null;
  test_macro_f1?: number | null;
  epochs_trained?: number | null;
  train_images?: number | null;
}

export interface Health {
  status: "ok" | "degraded";
  model: ModelCard;
  face_detector: string;
  assistant: "llm" | "rule-based";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  source?: "rule-based" | "llm";
  createdAt: number;
}

export interface ChatResponse {
  reply: string;
  source: "rule-based" | "llm";
  suggestions: string[];
}
