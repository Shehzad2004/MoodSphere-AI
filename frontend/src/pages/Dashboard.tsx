import clsx from "clsx";
import { motion } from "framer-motion";
import { Activity, BarChart3, BrainCircuit, CalendarDays, RefreshCw, ScanFace, Target, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fadeUp, stagger } from "@/animations/variants";
import { EmotionBadge } from "@/components/EmotionViz";
import { Button, EmptyState, GlassCard, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useTitle } from "@/hooks/useMisc";
import { PageShell } from "@/layouts/MainLayout";
import { api } from "@/services/api";
import { EMOTIONS, type Analytics, type ModelCard, type RangeKey } from "@/types";
import { EMOTION_META, pct, timeAgo } from "@/utils/emotions";

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "all", label: "All time" },
];

const tooltipStyle = {
  contentStyle: {
    background: "rgba(7,10,26,0.92)",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 14,
    fontSize: 12,
    color: "#e2e8f0",
  },
  labelStyle: { color: "#94a3b8" },
  itemStyle: { padding: 0 },
};

const axis = { stroke: "#475569", fontSize: 11, tickLine: false, axisLine: false };

function Kpi({ icon: Icon, label, value, sub, color }: { icon: typeof Activity; label: string; value: React.ReactNode; sub?: string; color: string }) {
  return (
    <GlassCard variants={fadeUp} className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wider text-slate-500">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${color}1f`, color }}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 font-display text-3xl font-bold text-white">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </GlassCard>
  );
}

export default function Dashboard() {
  useTitle("Dashboard");
  const { user } = useAuth();
  const [range, setRange] = useState<RangeKey>("7d");
  const [data, setData] = useState<Analytics | null>(null);
  const [model, setModel] = useState<ModelCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.analytics(range));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    api.modelCard().then(setModel).catch(() => setModel(null));
  }, []);

  const pie = data?.distribution.filter((d) => d.count > 0) ?? [];
  const trend = data?.daily_trend.map((d) => ({ ...d, label: new Date(d.date + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" }) })) ?? [];
  const monthly = data?.monthly.map((m) => ({ ...m, label: new Date(m.month + "-01T00:00:00").toLocaleDateString(undefined, { month: "short", year: "2-digit" }) })) ?? [];
  const confBars = data?.distribution.filter((d) => d.avg_confidence != null).map((d) => ({ ...d, conf: Math.round((d.avg_confidence ?? 0) * 100) })) ?? [];

  return (
    <PageShell>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="chip mb-3 border-cyan-400/25 text-cyan-200">
            <BarChart3 className="h-3.5 w-3.5" /> Mood dashboard
          </span>
          <h1 className="text-3xl font-bold text-white sm:text-4xl">Welcome back, {user?.name.split(" ")[0]}</h1>
          <p className="mt-2 text-sm text-slate-400">Insights from your saved analyses. Only results you chose to save appear here.</p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-1" role="tablist" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r.key}
              role="tab"
              aria-selected={range === r.key}
              onClick={() => setRange(r.key)}
              className={clsx("relative rounded-xl px-3.5 py-2 text-xs font-medium transition", range === r.key ? "text-white" : "text-slate-400 hover:text-white")}
            >
              {range === r.key && <motion.span layoutId="range-pill" className="absolute inset-0 rounded-xl bg-white/[0.08]" />}
              <span className="relative">{r.label}</span>
            </button>
          ))}
        </div>
      </div>

      {!user?.save_history && (
        <div className="mb-6 rounded-2xl border border-amber-300/20 bg-amber-400/5 p-4 text-sm text-amber-100">
          History saving is <b>off</b>, so new scans won't appear here. You can enable it in{" "}
          <Button variant="ghost" size="sm" to="/profile" className="!h-auto !px-1 !py-0 text-amber-200 underline">
            Profile → Privacy
          </Button>
          .
        </div>
      )}

      {error ? (
        <GlassCard>
          <EmptyState icon={<RefreshCw className="h-7 w-7" />} title="Couldn't load analytics" message={error} action={<Button onClick={load}>Retry</Button>} />
        </GlassCard>
      ) : loading && !data ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div>
          <div className="grid gap-6 lg:grid-cols-3"><Skeleton className="h-80 lg:col-span-2" /><Skeleton className="h-80" /></div>
        </div>
      ) : data && data.all_time_total === 0 ? (
        <GlassCard>
          <EmptyState
            icon={<ScanFace className="h-7 w-7" />}
            title="No analyses yet"
            message="Run a scan and use Capture snapshot to save your first result. Your charts will build up from real records."
            action={<Button to="/scanner" icon={<ScanFace className="h-4 w-4" />}>Open the scanner</Button>}
          />
        </GlassCard>
      ) : data ? (
        <motion.div variants={stagger(0.06)} initial="hidden" animate="show" className={clsx("space-y-6 transition-opacity", loading && "opacity-60")}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi icon={Activity} label="Total analyses" value={data.total_analyses} sub={`${data.all_time_total} all time`} color="#22e4ff" />
            <Kpi
              icon={Target}
              label="Most frequent"
              value={data.most_frequent ? <span>{EMOTION_META[data.most_frequent].emoji} {EMOTION_META[data.most_frequent].label}</span> : "—"}
              sub="in selected range"
              color={data.most_frequent ? EMOTION_META[data.most_frequent].color : "#94a3b8"}
            />
            <Kpi icon={CalendarDays} label="Today" value={data.today_count} sub="analyses saved today" color="#a855f7" />
            <Kpi icon={TrendingUp} label="Avg. confidence" value={pct(data.average_confidence)} sub="model certainty" color="#4ade80" />
          </div>

          {data.total_analyses === 0 ? (
            <GlassCard>
              <EmptyState icon={<CalendarDays className="h-7 w-7" />} title="Nothing in this range" message="Try a wider date range, or capture a new snapshot." />
            </GlassCard>
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-3">
                <GlassCard variants={fadeUp} className="lg:col-span-2">
                  <h3 className="font-semibold text-white">Mood trend</h3>
                  <p className="text-xs text-slate-500">Daily saved analyses by expression</p>
                  <div className="mt-4 h-72">
                    <ResponsiveContainer>
                      <AreaChart data={trend} margin={{ left: -20, right: 8, top: 8 }}>
                        <defs>
                          {EMOTIONS.map((e) => (
                            <linearGradient key={e} id={`g-${e}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={EMOTION_META[e].color} stopOpacity={0.55} />
                              <stop offset="100%" stopColor={EMOTION_META[e].color} stopOpacity={0.02} />
                            </linearGradient>
                          ))}
                        </defs>
                        <CartesianGrid stroke="rgba(148,163,184,0.08)" vertical={false} />
                        <XAxis dataKey="label" {...axis} minTickGap={16} />
                        <YAxis allowDecimals={false} {...axis} />
                        <Tooltip {...tooltipStyle} />
                        {EMOTIONS.map((e) => (
                          <Area key={e} type="monotone" dataKey={e} name={EMOTION_META[e].label} stackId="1" stroke={EMOTION_META[e].color} fill={`url(#g-${e})`} strokeWidth={1.5} />
                        ))}
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                <GlassCard variants={fadeUp}>
                  <h3 className="font-semibold text-white">Emotion distribution</h3>
                  <p className="text-xs text-slate-500">Share of analyses in range</p>
                  <div className="relative mt-2 h-56">
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={pie} dataKey="count" nameKey="emotion" innerRadius="62%" outerRadius="88%" paddingAngle={3} stroke="none">
                          {pie.map((d) => (
                            <Cell key={d.emotion} fill={EMOTION_META[d.emotion].color} />
                          ))}
                        </Pie>
                        <Tooltip {...tooltipStyle} formatter={(v, n) => [v as number, EMOTION_META[n as keyof typeof EMOTION_META]?.label ?? n]} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-display text-3xl font-bold text-white">{data.total_analyses}</span>
                      <span className="text-[10px] uppercase tracking-widest text-slate-500">analyses</span>
                    </div>
                  </div>
                  <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
                    {data.distribution.map((d) => (
                      <li key={d.emotion} className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-slate-300">
                          <span className="h-2 w-2 rounded-full" style={{ background: EMOTION_META[d.emotion].color }} />
                          {EMOTION_META[d.emotion].label}
                        </span>
                        <span className="tabular-nums text-slate-500">{d.percent}%</span>
                      </li>
                    ))}
                  </ul>
                </GlassCard>
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <GlassCard variants={fadeUp} className="lg:col-span-2">
                  <h3 className="font-semibold text-white">Monthly analytics</h3>
                  <p className="text-xs text-slate-500">Last 6 months, all saved analyses</p>
                  <div className="mt-4 h-64">
                    <ResponsiveContainer>
                      <BarChart data={monthly} margin={{ left: -20, right: 8, top: 8 }}>
                        <CartesianGrid stroke="rgba(148,163,184,0.08)" vertical={false} />
                        <XAxis dataKey="label" {...axis} />
                        <YAxis allowDecimals={false} {...axis} />
                        <Tooltip {...tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                        {EMOTIONS.map((e, i) => (
                          <Bar key={e} dataKey={e} name={EMOTION_META[e].label} stackId="m" fill={EMOTION_META[e].color} radius={i === EMOTIONS.length - 1 ? [6, 6, 0, 0] : 0} maxBarSize={42} />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                <GlassCard variants={fadeUp}>
                  <h3 className="font-semibold text-white">Emotion breakdown</h3>
                  <p className="text-xs text-slate-500">Average confidence per expression</p>
                  <div className="mt-4 h-64">
                    <ResponsiveContainer>
                      <BarChart data={confBars} layout="vertical" margin={{ left: 0, right: 16 }}>
                        <XAxis type="number" domain={[0, 100]} {...axis} unit="%" />
                        <YAxis type="category" dataKey="emotion" {...axis} width={64} tickFormatter={(e) => EMOTION_META[e as keyof typeof EMOTION_META].label} />
                        <Tooltip {...tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.03)" }} formatter={(v) => [`${v}%`, "Avg. confidence"]} />
                        <Bar dataKey="conf" radius={[0, 6, 6, 0]} maxBarSize={16}>
                          {confBars.map((d) => (
                            <Cell key={d.emotion} fill={EMOTION_META[d.emotion].color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <GlassCard variants={fadeUp} className="lg:col-span-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-white">Recent analyses</h3>
                    <Button variant="ghost" size="sm" to="/history">View all</Button>
                  </div>
                  <ul className="mt-3 divide-y divide-white/5">
                    {data.recent.map((r) => (
                      <li key={r.id} className="flex items-center justify-between py-3">
                        <EmotionBadge emotion={r.emotion} />
                        <span className="text-sm tabular-nums text-slate-300">{pct(r.confidence)}</span>
                        <span className="w-24 text-right text-xs text-slate-500">{timeAgo(r.created_at)}</span>
                      </li>
                    ))}
                  </ul>
                </GlassCard>
                <GlassCard variants={fadeUp}>
                  <h3 className="flex items-center gap-2 font-semibold text-white">
                    <BrainCircuit className="h-4 w-4 text-violet-300" /> Model card
                  </h3>
                  {model?.loaded ? (
                    <dl className="mt-4 space-y-2.5 text-sm">
                      {[
                        ["Engine", model.engine],
                        ["Test accuracy", pct(model.test_accuracy, 1)],
                        ["Macro F1", model.test_macro_f1 != null ? model.test_macro_f1.toFixed(3) : "—"],
                        ["Validation acc.", pct(model.val_accuracy, 1)],
                        ["Epochs trained", model.epochs_trained ?? "—"],
                        ["Training images", model.train_images?.toLocaleString() ?? "—"],
                      ].map(([k, v]) => (
                        <div key={k as string} className="flex justify-between">
                          <dt className="text-slate-500">{k}</dt>
                          <dd className="font-medium text-slate-200">{v as React.ReactNode}</dd>
                        </div>
                      ))}
                      <p className="pt-2 text-[11px] leading-relaxed text-slate-500">Measured on the held-out FER-2013 test split. Real-world webcam accuracy can differ.</p>
                    </dl>
                  ) : (
                    <p className="mt-4 text-sm text-slate-400">Model information is unavailable.</p>
                  )}
                </GlassCard>
              </div>
            </>
          )}
        </motion.div>
      ) : null}
    </PageShell>
  );
}
