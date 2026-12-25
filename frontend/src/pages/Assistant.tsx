import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, Info, ScanFace, Send, Trash2, User as UserIcon } from "lucide-react";
import { Fragment, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { EmotionBadge } from "@/components/EmotionViz";
import { Button, GlassCard } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useMood } from "@/context/MoodContext";
import { useToast } from "@/context/ToastContext";
import { useTitle } from "@/hooks/useMisc";
import { PageShell } from "@/layouts/MainLayout";
import { api } from "@/services/api";
import { SceneFallback } from "@/three/SceneCanvas";
import type { ChatMessage } from "@/types";
import { pct } from "@/utils/emotions";

const OrbScene = lazy(() => import("@/three/Scenes").then((m) => ({ default: m.OrbScene })));

const STARTERS = ["Explain my detected expression", "Suggest an activity", "Give me a breathing exercise", "Motivate me", "Help me focus", "Is my data stored?"];

/** Tiny, safe markdown: **bold**, *italic*, bullet lines and links. */
function inline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|https?:\/\/[^\s)]+)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**")) return <strong key={i} className="font-semibold text-white">{p.slice(2, -2)}</strong>;
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>;
    if (/^https?:\/\//.test(p)) return <a key={i} href={p} target="_blank" rel="noreferrer" className="text-cyan-300 underline">{p}</a>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}
function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-1.5">
      {text.split("\n").map((line, i) =>
        line.trim() === "" ? <div key={i} className="h-1" /> : (
          <p key={i} className={clsx(/^\s*(•|-|\d+\.)\s/.test(line) && "pl-1")}>{inline(line)}</p>
        ),
      )}
    </div>
  );
}

const storageKey = (uid: number | undefined) => `moodsphere.chat.${uid ?? "guest"}`;
const uid = () => Math.random().toString(36).slice(2);

export default function Assistant() {
  useTitle("MoodSphere Assistant");
  const { user } = useAuth();
  const { latest } = useMood();
  const toast = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>(STARTERS);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [mode, setMode] = useState<"llm" | "rule-based" | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const key = storageKey(user?.id);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      setMessages(raw ? JSON.parse(raw) : []);
    } catch {
      setMessages([]);
    }
    api.health().then((h) => setMode(h.assistant)).catch(() => setMode(null));
  }, [key]);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(messages.slice(-60)));
    } catch {
      /* ignore quota errors */
    }
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, typing, key]);

  const send = async (text: string) => {
    const msg = text.trim();
    if (!msg || typing) return;
    const userMsg: ChatMessage = { id: uid(), role: "user", content: msg, createdAt: Date.now() };
    const history = messages.slice(-10).map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, userMsg]);
    setInput("");
    setTyping(true);
    try {
      const [res] = await Promise.all([
        api.chat({ message: msg, history, current_emotion: latest?.emotion ?? null }),
        new Promise((r) => setTimeout(r, 550)), // let the typing indicator breathe
      ]);
      setMessages((m) => [...m, { id: uid(), role: "assistant", content: res.reply, source: res.source, createdAt: Date.now() }]);
      if (res.suggestions?.length) setSuggestions(res.suggestions);
    } catch (e) {
      toast.error("Assistant unavailable", (e as Error).message);
      setMessages((m) => m.filter((x) => x.id !== userMsg.id));
      setInput(msg);
    } finally {
      setTyping(false);
    }
  };

  const clear = () => {
    setMessages([]);
    setSuggestions(STARTERS);
    toast.info("Conversation cleared");
  };

  return (
    <PageShell>
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="flex flex-col gap-6">
          <GlassCard className="overflow-hidden p-0">
            <div className="h-48">
              <Suspense fallback={<SceneFallback className="h-full w-full" />}>
                <OrbScene rings={false} />
              </Suspense>
            </div>
            <div className="p-5 pt-0">
              <h1 className="font-display text-2xl font-bold text-white">MoodSphere Assistant</h1>
              <p className="mt-1 text-sm text-slate-400">Explains your results and suggests wellbeing ideas.</p>
              <span className="chip mt-3">
                <Bot className="h-3.5 w-3.5" /> {mode === "llm" ? "Powered by Claude" : mode === "rule-based" ? "Rule-based assistant" : "Offline"}
              </span>
            </div>
          </GlassCard>

          <GlassCard className="p-5">
            <p className="text-xs uppercase tracking-wider text-slate-500">Current estimated expression</p>
            {latest ? (
              <div className="mt-3 flex items-center justify-between">
                <EmotionBadge emotion={latest.emotion} className="text-sm" />
                <span className="text-sm text-slate-400">{pct(latest.confidence)}</span>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-400">No scan yet.</p>
            )}
            <p className="mt-3 flex gap-2 text-[11px] leading-relaxed text-slate-500">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              This comes from the facial-expression classifier in the scanner. The assistant doesn't see your camera and
              doesn't detect emotions itself.
            </p>
            <Button variant="secondary" size="sm" className="mt-4 w-full" to="/scanner" icon={<ScanFace className="h-4 w-4" />}>
              {latest ? "Scan again" : "Run a scan"}
            </Button>
          </GlassCard>
        </aside>

        <GlassCard className="flex h-[calc(100svh-9rem)] min-h-[560px] flex-col p-0">
          <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-gradient text-ink-950">
                <Bot className="h-5 w-5" />
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-ink-900 bg-emerald-400" />
              </span>
              <div>
                <p className="font-semibold text-white">MoodSphere Assistant</p>
                <p className="text-xs text-slate-500">{typing ? "typing…" : "Online"}</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={clear} disabled={!messages.length} icon={<Trash2 className="h-4 w-4" />}>
              Clear
            </Button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-6 sm:px-6" aria-live="polite">
            {messages.length === 0 && (
              <div className="mx-auto max-w-md pt-10 text-center">
                <p className="text-4xl" aria-hidden>👋</p>
                <h2 className="mt-3 font-display text-xl font-semibold text-white">Hi{user ? `, ${user.name.split(" ")[0]}` : ""}! How can I help?</h2>
                <p className="mt-2 text-sm text-slate-400">Ask about your scan result, or pick a suggestion below. I'm not a therapist, but I can share practical ideas.</p>
              </div>
            )}
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className={clsx("flex gap-3", m.role === "user" && "flex-row-reverse")}
                >
                  <span className={clsx("mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl", m.role === "user" ? "bg-white/10 text-slate-200" : "bg-gradient-to-br from-cyan-400/30 to-violet-500/30 text-cyan-200")}>
                    {m.role === "user" ? <UserIcon className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </span>
                  <div
                    className={clsx(
                      "max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
                      m.role === "user" ? "rounded-tr-md bg-brand-gradient text-ink-950" : "rounded-tl-md border border-white/10 bg-white/[0.04] text-slate-300",
                    )}
                  >
                    {m.role === "user" ? m.content : <RichText text={m.content} />}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {typing && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
                <span className="mt-1 flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/30 to-violet-500/30 text-cyan-200">
                  <Bot className="h-4 w-4" />
                </span>
                <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-md border border-white/10 bg-white/[0.04] px-4 py-3.5" aria-label="Assistant is typing">
                  {[0, 1, 2].map((i) => (
                    <motion.span key={i} className="h-2 w-2 rounded-full bg-cyan-300" animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
                  ))}
                </div>
              </motion.div>
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-white/5 p-4">
            <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
              {suggestions.map((s) => (
                <button key={s} onClick={() => send(s)} disabled={typing} className="chip shrink-0 transition hover:border-cyan-300/40 hover:text-cyan-100 disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="flex gap-2"
            >
              <input
                className="input flex-1"
                placeholder="Ask about your mood, an activity, breathing…"
                value={input}
                maxLength={1000}
                onChange={(e) => setInput(e.target.value)}
                aria-label="Message"
              />
              <Button type="submit" disabled={!input.trim()} loading={typing} aria-label="Send message" icon={!typing ? <Send className="h-4 w-4" /> : undefined} />
            </form>
            <p className="mt-2 text-center text-[10px] text-slate-600">General wellbeing suggestions only — not medical or psychological advice.</p>
          </div>
        </GlassCard>
      </div>
    </PageShell>
  );
}
