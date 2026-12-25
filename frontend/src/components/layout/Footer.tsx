import { Github, Lock, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/ui";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { to: "/scanner", label: "Emotion Scanner" },
      { to: "/recommendations", label: "Recommendations" },
      { to: "/assistant", label: "AI Assistant" },
      { to: "/dashboard", label: "Dashboard" },
    ],
  },
  {
    title: "Explore",
    links: [
      { to: "/#how-it-works", label: "How it works" },
      { to: "/#features", label: "Features" },
      { to: "/#emotions", label: "Emotion categories" },
      { to: "/#about", label: "About" },
    ],
  },
  {
    title: "Account",
    links: [
      { to: "/login", label: "Log in" },
      { to: "/signup", label: "Create account" },
      { to: "/history", label: "Mood history" },
      { to: "/privacy", label: "Privacy" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="relative mt-24 border-t border-white/5 bg-ink-950/60">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent" />
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-400">
            Real-time facial expression analysis with personalised, wellbeing-focused recommendations.
          </p>
          <div className="mt-5 flex flex-col gap-2 text-xs text-slate-500">
            <span className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-cyan-300" /> Webcam images are never stored.
            </span>
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-300" /> History is opt-in and deletable anytime.
            </span>
          </div>
        </div>
        {COLUMNS.map((c) => (
          <div key={c.title}>
            <h4 className="mb-4 text-xs font-semibold uppercase tracking-widest text-slate-500">{c.title}</h4>
            <ul className="space-y-2.5">
              {c.links.map((l) => (
                <li key={l.label}>
                  <Link to={l.to} className="text-sm text-slate-300 transition hover:text-cyan-200">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/5">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-5 py-6 text-xs text-slate-500 sm:flex-row sm:px-8">
          <p>
            © {new Date().getFullYear()} MoodSphere AI. Results are estimated facial expressions, not medical or
            psychological assessments.
          </p>
          <a href="https://github.com/Shehzad2004/MoodSphere-AI" target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-slate-300">
            <Github className="h-4 w-4" /> Source on GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
