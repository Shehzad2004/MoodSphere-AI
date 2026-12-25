import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { Briefcase, Clock, Dumbbell, HeartPulse, Music2, Quote, RefreshCw, ScanFace, Shuffle, Sparkles } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { fadeUp, stagger } from "@/animations/variants";
import { Button, EmptyState, GlassCard, Skeleton } from "@/components/ui";
import { useMood } from "@/context/MoodContext";
import { useTitle } from "@/hooks/useMisc";
import { PageShell } from "@/layouts/MainLayout";
import { api } from "@/services/api";
import { SceneFallback } from "@/three/SceneCanvas";
import { EMOTIONS, type Emotion, type RecItem, type Recommendations } from "@/types";
import { EMOTION_META, pct, timeAgo } from "@/utils/emotions";

const MoodScene = lazy(() => import("@/three/Scenes").then((m) => ({ default: m.MoodScene })));

const SECTIONS = [
  { key: "activities", title: "Activities", icon: Dumbbell },
  { key: "wellness", title: "Wellness tips", icon: HeartPulse },
  { key: "productivity", title: "Productivity", icon: Briefcase },
] as const;

function ItemCard({ item, color }: { item: RecItem; color: string }) {
  return (
    <motion.div variants={fadeUp} whileHover={{ y: -4 }} className="glass group h-full p-5">
      <div className="mb-3 h-1 w-10 rounded-full" style={{ background: color }} />
      <h4 className="font-semibold text-white">{item.title}</h4>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{item.description}</p>
      {item.duration && item.duration !== "—" && (
        <span className="chip mt-4 text-[11px]">
          <Clock className="h-3 w-3" /> {item.duration}
        </span>
      )}
    </motion.div>
  );
}

export default function RecommendationsPage() {
  useTitle("Recommendations");
  const [params, setParams] = useSearchParams();
  const { latest } = useMood();
  const fromUrl = params.get("emotion") as Emotion | null;
  const emotion: Emotion = fromUrl && EMOTIONS.includes(fromUrl) ? fromUrl : latest?.emotion ?? "neutral";
  const [data, setData] = useState<Recommendations | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seed, setSeed] = useState<number | undefined>(undefined);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const meta = EMOTION_META[emotion];

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.recommendations(emotion, seed));
      setQuoteIdx(0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [emotion, seed]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!data) return;
    const id = setInterval(() => setQuoteIdx((i) => (i + 1) % data.categories.motivation.length), 6000);
    return () => clearInterval(id);
  }, [data]);

  const select = (e: Emotion) => setParams({ emotion: e }, { replace: true });

  return (
    <PageShell>
      <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <span className="chip mb-3 border-violet-400/25 text-violet-200">
            <Sparkles className="h-3.5 w-3.5" /> Mood recommendation engine
          </span>
          <AnimatePresence mode="wait">
            <motion.div key={emotion} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
              <h1 className="text-3xl font-bold text-white sm:text-5xl">
                <span aria-hidden>{meta.emoji}</span> {data?.headline ?? meta.label}
              </h1>
              <p className="mt-3 max-w-xl text-slate-400">{data?.summary}</p>
            </motion.div>
          </AnimatePresence>
          <p className="mt-4 text-xs text-slate-500">
            {latest && !fromUrl
              ? `Based on your latest scan: ${EMOTION_META[latest.emotion].label} (${pct(latest.confidence)}) · ${timeAgo(new Date(latest.at).toISOString())}`
              : latest
                ? `Your latest scan: ${EMOTION_META[latest.emotion].label} (${pct(latest.confidence)})`
                : "No scan yet — showing ideas for a neutral mood. Pick any mood below or run a scan."}
          </p>

          <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Choose a mood">
            {EMOTIONS.map((e) => {
              const m = EMOTION_META[e];
              const active = e === emotion;
              return (
                <button
                  key={e}
                  role="tab"
                  aria-selected={active}
                  onClick={() => select(e)}
                  className={clsx(
                    "relative rounded-full border px-4 py-2 text-sm font-medium transition",
                    active ? "text-white" : "border-white/10 text-slate-400 hover:border-white/25 hover:text-white",
                  )}
                  style={active ? { borderColor: `${m.color}99`, background: `${m.color}22`, boxShadow: `0 0 20px -6px ${m.color}` } : undefined}
                >
                  <span aria-hidden>{m.emoji}</span> {m.label}
                </button>
              );
            })}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="secondary" size="sm" onClick={() => setSeed(Math.floor(Math.random() * 100000))} icon={<Shuffle className="h-4 w-4" />}>
              Shuffle ideas
            </Button>
            <Button variant="ghost" size="sm" to="/scanner" icon={<ScanFace className="h-4 w-4" />}>
              Scan again
            </Button>
          </div>
        </div>
        <div className="relative h-[300px] sm:h-[360px]">
          <Suspense fallback={<SceneFallback className="h-full w-full" />}>
            <MoodScene active={emotion} color={meta.color} />
          </Suspense>
        </div>
      </div>

      {error ? (
        <GlassCard className="mt-10">
          <EmptyState
            icon={<RefreshCw className="h-7 w-7" />}
            title="Couldn't load recommendations"
            message={error}
            action={<Button onClick={load}>Try again</Button>}
          />
        </GlassCard>
      ) : loading || !data ? (
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      ) : (
        <motion.div key={`${emotion}-${seed}`} variants={stagger(0.06)} initial="hidden" animate="show" className="mt-10 space-y-12">
          {/* Motivation */}
          <motion.div variants={fadeUp} className="glass neon-border relative overflow-hidden p-8 text-center">
            <div className="pointer-events-none absolute inset-0 opacity-20" style={{ background: `radial-gradient(circle at 50% 0%, ${meta.color}, transparent 70%)` }} />
            <Quote className="mx-auto h-8 w-8 text-slate-500" />
            <AnimatePresence mode="wait">
              <motion.p
                key={quoteIdx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mx-auto mt-4 max-w-2xl font-display text-xl font-medium text-white sm:text-2xl"
              >
                {data.categories.motivation[quoteIdx]}
              </motion.p>
            </AnimatePresence>
            <p className="mt-3 text-xs uppercase tracking-widest text-slate-500">Motivational message</p>
          </motion.div>

          {/* Music */}
          <section>
            <h2 className="mb-5 flex items-center gap-2 text-xl font-semibold text-white">
              <Music2 className="h-5 w-5" style={{ color: meta.color }} /> Music recommendations
            </h2>
            <motion.div variants={stagger(0.06)} className="grid gap-4 md:grid-cols-3">
              {data.categories.music.map((m) => (
                <motion.div key={m.title} variants={fadeUp} whileHover={{ y: -4 }} className="glass group relative overflow-hidden p-5">
                  <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-20 blur-2xl transition group-hover:opacity-40" style={{ background: meta.color }} />
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: `${meta.color}22`, color: meta.color }}>
                    <Music2 className="h-5 w-5" />
                  </div>
                  <h4 className="mt-4 font-semibold text-white">{m.title}</h4>
                  <p className="mt-1.5 text-sm text-slate-400">{m.description}</p>
                  {m.links && (
                    <div className="mt-4 flex gap-2">
                      <a href={m.links.youtube} target="_blank" rel="noreferrer" className="chip hover:border-rose-400/40 hover:text-rose-200">
                        YouTube
                      </a>
                      <a href={m.links.spotify} target="_blank" rel="noreferrer" className="chip hover:border-emerald-400/40 hover:text-emerald-200">
                        Spotify
                      </a>
                    </div>
                  )}
                </motion.div>
              ))}
            </motion.div>
          </section>

          {SECTIONS.map((s) => (
            <section key={s.key}>
              <h2 className="mb-5 flex items-center gap-2 text-xl font-semibold text-white">
                <s.icon className="h-5 w-5" style={{ color: meta.color }} /> {s.title}
              </h2>
              <motion.div variants={stagger(0.06)} className="grid gap-4 md:grid-cols-3">
                {data.categories[s.key].map((it) => (
                  <ItemCard key={it.title} item={it} color={meta.color} />
                ))}
              </motion.div>
            </section>
          ))}

          <p className="rounded-2xl border border-white/5 bg-white/[0.02] p-4 text-center text-xs text-slate-500">{data.disclaimer}</p>
        </motion.div>
      )}
    </PageShell>
  );
}
