import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Filter, History as HistoryIcon, Lightbulb, ScanFace, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { EmotionBadge, EmotionBars } from "@/components/EmotionViz";
import { Button, ConfirmModal, EmptyState, GlassCard, Modal, Skeleton } from "@/components/ui";
import { useToast } from "@/context/ToastContext";
import { useTitle } from "@/hooks/useMisc";
import { PageShell } from "@/layouts/MainLayout";
import { api } from "@/services/api";
import { EMOTIONS, type AnalysisRecord, type Emotion, type RangeKey } from "@/types";
import { EMOTION_META, formatDateTime, pct } from "@/utils/emotions";

const PAGE = 10;

export default function History() {
  useTitle("Mood history");
  const toast = useToast();
  const [emotion, setEmotion] = useState<Emotion | "">("");
  const [range, setRange] = useState<RangeKey>("all");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<AnalysisRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<AnalysisRecord | null>(null);
  const [toDelete, setToDelete] = useState<AnalysisRecord | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.history({ emotion, range, limit: PAGE, offset: page * PAGE });
      setItems(r.items);
      setTotal(r.total);
    } catch (e) {
      toast.error("Couldn't load history", (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [emotion, range, page, toast]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => setPage(0), [emotion, range]);

  const doDelete = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await api.deleteRecord(toDelete.id);
      toast.success("Record deleted");
      setToDelete(null);
      if (items.length === 1 && page > 0) setPage((p) => p - 1);
      else load();
    } catch (e) {
      toast.error("Delete failed", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const doClear = async () => {
    setBusy(true);
    try {
      const r = await api.clearHistory();
      toast.success("History cleared", `${r.deleted} record${r.deleted === 1 ? "" : "s"} deleted`);
      setClearOpen(false);
      setPage(0);
      load();
    } catch (e) {
      toast.error("Couldn't clear history", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <PageShell>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="chip mb-3 border-cyan-400/25 text-cyan-200">
            <HistoryIcon className="h-3.5 w-3.5" /> Mood history
          </span>
          <h1 className="text-3xl font-bold text-white sm:text-4xl">Your saved analyses</h1>
          <p className="mt-2 text-sm text-slate-400">Only results are stored — never images. Delete anything, anytime.</p>
        </div>
        <Button variant="danger" onClick={() => setClearOpen(true)} disabled={total === 0 && !emotion && range === "all"} icon={<Trash2 className="h-4 w-4" />}>
          Clear history
        </Button>
      </div>

      <GlassCard className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <span className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-500">
            <Filter className="h-3.5 w-3.5" /> Filters
          </span>
          <select className="input sm:w-48" value={emotion} onChange={(e) => setEmotion(e.target.value as Emotion | "")} aria-label="Filter by expression">
            <option value="">All expressions</option>
            {EMOTIONS.map((e) => (
              <option key={e} value={e}>
                {EMOTION_META[e].emoji} {EMOTION_META[e].label}
              </option>
            ))}
          </select>
          <select className="input sm:w-48" value={range} onChange={(e) => setRange(e.target.value as RangeKey)} aria-label="Filter by date">
            <option value="today">Today</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="all">All time</option>
          </select>
          <span className="text-xs text-slate-500 sm:ml-auto">{total} record{total === 1 ? "" : "s"}</span>
        </div>
      </GlassCard>

      <GlassCard className="mt-6 p-0">
        {loading ? (
          <div className="space-y-3 p-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ScanFace className="h-7 w-7" />}
            title={emotion || range !== "all" ? "No matching records" : "Your history is empty"}
            message={emotion || range !== "all" ? "Try different filters." : "Capture a snapshot in the scanner (with history enabled) to save results here."}
            action={!emotion && range === "all" ? <Button to="/scanner">Open scanner</Button> : undefined}
          />
        ) : (
          <ul className="divide-y divide-white/5">
            <AnimatePresence initial={false}>
              {items.map((r) => (
                <motion.li
                  key={r.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -30 }}
                  className="flex flex-col gap-3 px-5 py-4 transition hover:bg-white/[0.02] sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-4 sm:w-64">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl text-xl" style={{ background: `${EMOTION_META[r.emotion].color}1f` }} aria-hidden>
                      {EMOTION_META[r.emotion].emoji}
                    </span>
                    <div>
                      <EmotionBadge emotion={r.emotion} />
                      <p className="mt-1 text-xs text-slate-500">{formatDateTime(r.created_at)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 sm:w-40">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                      <div className="h-full rounded-full" style={{ width: pct(r.confidence), background: EMOTION_META[r.emotion].color }} />
                    </div>
                    <span className="w-10 text-right text-sm tabular-nums text-slate-300">{pct(r.confidence)}</span>
                  </div>
                  <p className="line-clamp-2 flex-1 text-xs text-slate-400 sm:px-4">{r.recommendation_summary}</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setView(r)}>
                      View
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setToDelete(r)} aria-label="Delete record" icon={<Trash2 className="h-4 w-4 text-rose-300" />} />
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-white/5 px-5 py-3">
            <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)} icon={<ChevronLeft className="h-4 w-4" />}>
              Previous
            </Button>
            <span className="text-xs text-slate-500">
              Page {page + 1} of {pages}
            </span>
            <Button size="sm" variant="ghost" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </GlassCard>

      <Modal open={!!view} onClose={() => setView(null)} title="Analysis details" maxWidth="max-w-lg">
        {view && (
          <div>
            <div className="flex items-center justify-between">
              <EmotionBadge emotion={view.emotion} className="text-sm" />
              <span className="text-xs text-slate-500">{formatDateTime(view.created_at)}</span>
            </div>
            <div className="mt-5">
              <EmotionBars probabilities={view.probabilities} highlight={view.emotion} compact />
            </div>
            {view.recommendation_summary && (
              <p className="mt-5 rounded-xl bg-white/[0.03] p-3 text-sm text-slate-300">{view.recommendation_summary}</p>
            )}
            <Button className="mt-5 w-full" to={`/recommendations?emotion=${view.emotion}`} icon={<Lightbulb className="h-4 w-4" />}>
              Open recommendations
            </Button>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={doDelete}
        loading={busy}
        title="Delete this record?"
        message={toDelete ? <>The {EMOTION_META[toDelete.emotion].label.toLowerCase()} analysis from {formatDateTime(toDelete.created_at)} will be permanently deleted.</> : null}
        confirmLabel="Delete"
      />
      <ConfirmModal
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={doClear}
        loading={busy}
        title="Clear your entire history?"
        message="All saved analyses will be permanently deleted. Your dashboard charts will reset. This can't be undone."
        confirmLabel="Clear history"
      />
    </PageShell>
  );
}
