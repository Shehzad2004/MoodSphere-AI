import { motion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Camera,
  Eye,
  History,
  Lightbulb,
  Lock,
  ScanFace,
  Sparkles,
  Wand2,
  Zap,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { fadeUp, inView, stagger } from "@/animations/variants";
import { Button, GlassCard, SectionHeading } from "@/components/ui";
import { useTitle } from "@/hooks/useMisc";
import { api } from "@/services/api";
import { SceneFallback } from "@/three/SceneCanvas";
import type { ModelCard } from "@/types";
import { EMOTIONS } from "@/types";
import { EMOTION_META, pct } from "@/utils/emotions";

const HeroScene = lazy(() => import("@/three/Scenes"));
const OrbScene = lazy(() => import("@/three/Scenes").then((m) => ({ default: m.OrbScene })));

const STEPS = [
  { icon: Camera, title: "Connect your camera", text: "Allow webcam access. Frames are analysed in memory and never stored." },
  { icon: ScanFace, title: "AI analyses your expression", text: "MediaPipe tracks your face live while our CNN classifies your expression." },
  { icon: Sparkles, title: "Discover your estimated mood", text: "See the top expression, confidence and the full probability breakdown." },
  { icon: Lightbulb, title: "Get personalised ideas", text: "Music, activities, wellness and productivity tips matched to your mood." },
];

const FEATURES = [
  { icon: Zap, title: "Real-time emotion detection", text: "Throttled live analysis with smoothing, so results are stable and the server isn't flooded." },
  { icon: Eye, title: "Eye contact & blink tracking", text: "MediaPipe Face Landmarker measures gaze, head pose and blink rate directly in your browser." },
  { icon: Wand2, title: "Personalised recommendations", text: "A structured engine with music, activities, wellness, productivity and motivation." },
  { icon: BarChart3, title: "Emotion analytics", text: "Distribution, daily trends and monthly analytics built from your real saved results." },
  { icon: History, title: "Mood history", text: "Opt-in history you can filter, review and delete — record by record or all at once." },
  { icon: Bot, title: "Interactive AI assistant", text: "Explains your results and suggests next steps. Separate from the classifier, by design." },
];

function Hero() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 120]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  return (
    <section ref={ref} className="relative min-h-[100svh] overflow-hidden pt-28 sm:pt-32">
      <div className="pointer-events-none absolute left-1/2 top-1/3 -z-10 h-[620px] w-[620px] -translate-x-1/2 rounded-full bg-violet-600/20 blur-[120px]" />
      <div className="mx-auto grid max-w-7xl items-center gap-6 px-5 sm:px-8 lg:grid-cols-[1.05fr_1fr]">
        <motion.div style={{ y, opacity }} variants={stagger(0.12)} initial="hidden" animate="show" className="relative z-10">
          <motion.span variants={fadeUp} className="chip mb-6 border-cyan-400/25 text-cyan-200">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-300 opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-300" />
            </span>
            Facial expression AI · 7 expression classes
          </motion.span>
          <motion.h1 variants={fadeUp} className="text-[2.6rem] font-bold leading-[1.05] text-white sm:text-6xl xl:text-7xl">
            Your Face. <br />
            Your Feelings. <br />
            <span className="text-gradient">Our Intelligence.</span>
          </motion.h1>
          <motion.p variants={fadeUp} className="mt-6 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
            Discover what your expressions reveal. Experience intelligent emotion analysis and personalized recommendations
            powered by AI.
          </motion.p>
          <motion.div variants={fadeUp} className="mt-9 flex flex-wrap gap-4">
            <Button size="lg" to="/scanner" icon={<ScanFace className="h-5 w-5" />}>
              Start Mood Analysis
            </Button>
            <Button size="lg" variant="secondary" to="/#features">
              Explore Features <ArrowRight className="h-4 w-4" />
            </Button>
          </motion.div>
          <motion.div variants={fadeUp} className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-xs text-slate-400">
            <span className="flex items-center gap-2"><Lock className="h-4 w-4 text-cyan-300" /> No images stored</span>
            <span className="flex items-center gap-2"><Eye className="h-4 w-4 text-cyan-300" /> MediaPipe face tracking</span>
            <span className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-cyan-300" /> CNN trained on FER-2013</span>
          </motion.div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
          className="relative -mx-5 h-[440px] sm:h-[540px] lg:mx-0 lg:h-[640px]"
        >
          <div className="pointer-events-none absolute inset-[18%] rounded-full border border-cyan-300/10" />
          <div className="pointer-events-none absolute inset-[8%] animate-spin-slow rounded-full border border-dashed border-violet-400/15" />
          <Suspense fallback={<SceneFallback className="h-full w-full" />}>
            <HeroScene />
          </Suspense>
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 1.1 }}
            className="glass absolute bottom-10 right-4 hidden rounded-2xl px-4 py-3 sm:block"
          >
            <p className="text-[10px] uppercase tracking-widest text-slate-500">Scanning</p>
            <p className="font-display text-sm font-semibold text-white">468 facial landmarks</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 1.3 }}
            className="glass absolute left-4 top-16 hidden rounded-2xl px-4 py-3 sm:block"
          >
            <p className="text-[10px] uppercase tracking-widest text-slate-500">Output</p>
            <p className="font-display text-sm font-semibold text-white">Expression + confidence</p>
          </motion.div>
        </motion.div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-ink-950" />
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8">
      <SectionHeading eyebrow="How it works" title={<>From a glance to <span className="text-gradient">insight</span> in seconds</>} subtitle="Four simple steps. Everything happens live, and nothing about your face is saved." />
      <motion.div variants={stagger(0.12)} {...inView} className="relative grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <div className="pointer-events-none absolute left-0 right-0 top-12 hidden h-px bg-gradient-to-r from-transparent via-cyan-400/30 to-transparent lg:block" />
        {STEPS.map((s, i) => (
          <GlassCard key={s.title} variants={fadeUp} hover className="group">
            <div className="mb-5 flex items-center justify-between">
              <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400/20 to-violet-500/20 text-cyan-200 transition group-hover:scale-110">
                <s.icon className="h-6 w-6" />
              </div>
              <span className="font-display text-4xl font-bold text-white/[0.06]">0{i + 1}</span>
            </div>
            <h3 className="text-lg font-semibold text-white">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">{s.text}</p>
          </GlassCard>
        ))}
      </motion.div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8">
      <SectionHeading eyebrow="Features" title={<>Everything you need to <span className="text-gradient">understand your moods</span></>} />
      <motion.div variants={stagger(0.08)} {...inView} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <GlassCard key={f.title} variants={fadeUp} hover className="group overflow-hidden">
            <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-cyan-400/10 blur-2xl transition group-hover:bg-violet-500/20" />
            <f.icon className="h-7 w-7 text-cyan-300 transition group-hover:text-violet-300" />
            <h3 className="mt-5 text-lg font-semibold text-white">{f.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.text}</p>
          </GlassCard>
        ))}
      </motion.div>
    </section>
  );
}

function EmotionCategories() {
  return (
    <section id="emotions" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8">
      <SectionHeading eyebrow="Emotion categories" title={<>Seven expressions, <span className="text-gradient">one sphere</span></>} subtitle="The model is trained to recognise the seven expression classes of the FER-2013 dataset." />
      <motion.div variants={stagger(0.07)} {...inView} className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-7">
        {EMOTIONS.map((e) => {
          const m = EMOTION_META[e];
          return (
            <motion.div
              key={e}
              variants={fadeUp}
              whileHover={{ y: -8 }}
              className="glass group flex flex-col items-center p-5 text-center"
            >
              <div className="relative mb-4 flex h-16 w-16 items-center justify-center">
                <span className="absolute inset-0 rounded-full opacity-60 blur-xl transition group-hover:opacity-100" style={{ background: m.color }} />
                <span className="relative flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-ink-900/60 text-2xl backdrop-blur" aria-hidden>
                  {m.emoji}
                </span>
              </div>
              <h3 className="font-display text-base font-semibold text-white">{m.label}</h3>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{m.description}</p>
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
}

function About() {
  const [card, setCard] = useState<ModelCard | null>(null);
  useEffect(() => {
    api.modelCard().then(setCard).catch(() => setCard(null));
  }, []);
  return (
    <section id="about" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8">
      <div className="glass neon-border grid items-center gap-8 overflow-hidden p-6 sm:p-10 lg:grid-cols-2">
        <div className="relative h-[320px] sm:h-[380px]">
          <Suspense fallback={<SceneFallback className="h-full w-full" />}>
            <OrbScene />
          </Suspense>
        </div>
        <motion.div variants={stagger(0.1)} {...inView}>
          <motion.span variants={fadeUp} className="chip mb-4 border-violet-400/25 text-violet-200">About MoodSphere AI</motion.span>
          <motion.h2 variants={fadeUp} className="text-3xl font-bold text-white sm:text-4xl">
            Honest AI for <span className="text-gradient">everyday wellbeing</span>
          </motion.h2>
          <motion.p variants={fadeUp} className="mt-4 text-sm leading-relaxed text-slate-400 sm:text-base">
            MoodSphere combines MediaPipe face tracking with a convolutional neural network trained on the FER-2013
            dataset. It estimates your <em>facial expression</em> — not your inner feelings — and turns that estimate into
            gentle, practical suggestions. Expressions are imperfect signals: lighting, head angle and personal style all
            matter, so treat every result as a hint, not a diagnosis.
          </motion.p>
          <motion.div variants={fadeUp} className="mt-6 grid grid-cols-3 gap-3">
            {[
              { k: "Test accuracy", v: card?.loaded ? pct(card.test_accuracy, 1) : "—" },
              { k: "Classes", v: card?.classes?.length ?? 7 },
              { k: "Input", v: card?.input_size ? `${card.input_size}×${card.input_size}` : "48×48" },
            ].map((s) => (
              <div key={s.k} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="font-display text-2xl font-bold text-white">{s.v}</p>
                <p className="mt-1 text-[11px] uppercase tracking-wider text-slate-500">{s.k}</p>
              </div>
            ))}
          </motion.div>
          <motion.p variants={fadeUp} className="mt-3 text-[11px] text-slate-500">
            {card?.loaded
              ? "Accuracy measured on the held-out FER-2013 test split by ml/evaluate.py."
              : "Model metrics appear here once the backend is running with a trained model."}
          </motion.p>
        </motion.div>
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section className="relative mx-auto max-w-5xl px-5 py-16 text-center sm:px-8">
      <motion.div variants={stagger(0.1)} {...inView} className="relative">
        <div className="pointer-events-none absolute inset-0 -z-10 mx-auto h-full max-w-3xl rounded-full bg-cyan-500/10 blur-[100px]" />
        <motion.h2 variants={fadeUp} className="text-3xl font-bold text-white sm:text-5xl">
          Ready to see what your <span className="text-gradient">face is saying?</span>
        </motion.h2>
        <motion.p variants={fadeUp} className="mx-auto mt-4 max-w-xl text-slate-400">
          It takes a few seconds. No sign-up needed to try — create an account to keep your mood history.
        </motion.p>
        <motion.div variants={fadeUp} className="mt-8 flex flex-wrap justify-center gap-4">
          <Button size="lg" to="/scanner" icon={<ScanFace className="h-5 w-5" />}>
            Start Mood Analysis
          </Button>
          <Button size="lg" variant="secondary" to="/signup">
            Create free account
          </Button>
        </motion.div>
      </motion.div>
    </section>
  );
}

export default function Landing() {
  useTitle("Your Face. Your Feelings. Our Intelligence.");
  return (
    <>
      <Hero />
      <HowItWorks />
      <Features />
      <EmotionCategories />
      <About />
      <CTA />
    </>
  );
}
