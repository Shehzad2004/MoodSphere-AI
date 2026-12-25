import { Camera, Database, Eye, Server, ShieldCheck, Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp, stagger } from "@/animations/variants";
import { GlassCard } from "@/components/ui";
import { useTitle } from "@/hooks/useMisc";
import { PageShell } from "@/layouts/MainLayout";

const ITEMS = [
  { icon: Camera, title: "Camera use", text: "The camera is only active while the Emotion Scanner is open and you've started it. Stop it anytime with “Stop camera”." },
  { icon: Eye, title: "In-browser tracking", text: "Live face tracking, eye contact and blink detection run in your browser with MediaPipe. Those frames never leave your device." },
  { icon: Server, title: "Server analysis", text: "About once per second a single frame is sent to your MoodSphere server, analysed in memory by the emotion model and discarded immediately. Frames are never written to disk." },
  { icon: Database, title: "What is stored", text: "Only if you're logged in and history is enabled, and only when you capture a snapshot: the predicted expression, confidence scores, a short recommendation summary and the time. No images, no video." },
  { icon: Trash2, title: "Your control", text: "Turn history off, delete single records, clear everything, or delete your account — which removes all your data." },
  { icon: ShieldCheck, title: "Not a diagnosis", text: "Results are estimated facial expressions. They are not medical or psychological assessments, and the recommendations are not treatment." },
];

export default function Privacy() {
  useTitle("Privacy");
  return (
    <PageShell className="max-w-5xl">
      <h1 className="text-3xl font-bold text-white sm:text-5xl">
        Privacy, <span className="text-gradient">by design</span>
      </h1>
      <p className="mt-3 max-w-2xl text-slate-400">MoodSphere AI collects the minimum needed to work. Here's exactly what happens to your data.</p>
      <motion.div variants={stagger(0.08)} initial="hidden" animate="show" className="mt-10 grid gap-5 sm:grid-cols-2">
        {ITEMS.map((i) => (
          <GlassCard key={i.title} variants={fadeUp}>
            <i.icon className="h-6 w-6 text-cyan-300" />
            <h3 className="mt-4 font-semibold text-white">{i.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">{i.text}</p>
          </GlassCard>
        ))}
      </motion.div>
    </PageShell>
  );
}
