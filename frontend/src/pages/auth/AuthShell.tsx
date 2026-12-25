import { motion } from "framer-motion";
import { lazy, Suspense, type ReactNode } from "react";
import { SceneFallback } from "@/three/SceneCanvas";

const OrbScene = lazy(() => import("@/three/Scenes").then((m) => ({ default: m.OrbScene })));

/** Two-column auth layout: form on the left, animated AI orb on the right. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid min-h-[calc(100svh-4rem)] max-w-6xl items-center gap-10 px-5 pb-10 pt-28 sm:px-8 lg:grid-cols-2">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="glass-strong neon-border mx-auto w-full max-w-md p-7 sm:p-9">
        <h1 className="text-2xl font-bold text-white sm:text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-slate-400">{subtitle}</p>
        <div className="mt-7">{children}</div>
      </motion.div>
      <div className="relative hidden h-[520px] lg:block">
        <Suspense fallback={<SceneFallback className="h-full w-full" />}>
          <OrbScene />
        </Suspense>
        <p className="absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-center text-sm text-slate-400">
          Your Face. Your Feelings. <span className="text-gradient font-semibold">Our Intelligence.</span>
        </p>
      </div>
    </div>
  );
}
