import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, History, LayoutDashboard, LogOut, Menu, ScanFace, Sparkles, User as UserIcon, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { Button, Logo } from "@/components/ui";

const LINKS = [
  { to: "/scanner", label: "Scanner" },
  { to: "/recommendations", label: "Recommendations" },
  { to: "/assistant", label: "Assistant" },
  { to: "/dashboard", label: "Dashboard", auth: true },
  { to: "/history", label: "History", auth: true },
];

export function Avatar({ name, url, size = 36 }: { name: string; url?: string | null; size?: number }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return url ? (
    <img src={url} alt={name} width={size} height={size} className="rounded-full border border-white/15 object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      className="flex items-center justify-center rounded-full bg-brand-gradient font-display text-xs font-bold text-ink-950"
      style={{ width: size, height: size }}
    >
      {initials}
    </span>
  );
}

export function Navbar() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    setOpen(false);
    setMenu(false);
  }, [location.pathname]);

  useEffect(() => {
    const close = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenu(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const doLogout = async () => {
    await logout();
    toast.info("Signed out", "See you soon!");
    navigate("/");
  };

  const links = LINKS.filter((l) => !l.auth || user);

  return (
    <header
      className={clsx(
        "fixed inset-x-0 top-0 z-50 transition-all duration-500",
        scrolled ? "border-b border-white/5 bg-ink-950/70 py-3 backdrop-blur-xl" : "py-5",
      )}
    >
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 sm:px-8" aria-label="Main navigation">
        <Link to="/" aria-label="MoodSphere AI home">
          <Logo />
        </Link>

        <div className="hidden items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-1 backdrop-blur-xl lg:flex">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                clsx(
                  "relative rounded-xl px-4 py-2 text-sm font-medium transition-colors",
                  isActive ? "text-white" : "text-slate-400 hover:text-white",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="nav-pill"
                      className="absolute inset-0 rounded-xl bg-white/[0.08] shadow-[inset_0_0_0_1px_rgba(34,228,255,0.25)]"
                      transition={{ type: "spring", stiffness: 400, damping: 32 }}
                    />
                  )}
                  <span className="relative">{l.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>

        <div className="hidden items-center gap-3 lg:flex">
          {user ? (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenu((m) => !m)}
                className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] py-1.5 pl-1.5 pr-3 transition hover:border-cyan-300/30"
                aria-haspopup="menu"
                aria-expanded={menu}
              >
                <Avatar name={user.name} url={user.avatar_url} size={30} />
                <span className="max-w-[120px] truncate text-sm text-slate-200">{user.name.split(" ")[0]}</span>
                <ChevronDown className={clsx("h-4 w-4 text-slate-400 transition", menu && "rotate-180")} />
              </button>
              <AnimatePresence>
                {menu && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.18 }}
                    className="glass-strong absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl p-1.5"
                  >
                    <div className="border-b border-white/5 px-3 py-2.5">
                      <p className="truncate text-sm font-medium text-white">{user.name}</p>
                      <p className="truncate text-xs text-slate-400">{user.email}</p>
                    </div>
                    {[
                      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
                      { to: "/history", label: "Mood history", icon: History },
                      { to: "/profile", label: "Profile & settings", icon: UserIcon },
                    ].map((i) => (
                      <Link key={i.to} to={i.to} role="menuitem" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-slate-300 hover:bg-white/5 hover:text-white">
                        <i.icon className="h-4 w-4" /> {i.label}
                      </Link>
                    ))}
                    <button onClick={doLogout} role="menuitem" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/10">
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <>
              <Button variant="ghost" size="sm" to="/login">
                Log in
              </Button>
              <Button size="sm" to="/signup" icon={<Sparkles className="h-4 w-4" />}>
                Get started
              </Button>
            </>
          )}
        </div>

        <button
          className="rounded-xl border border-white/10 bg-white/[0.04] p-2 text-slate-200 lg:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden lg:hidden"
          >
            <div className="glass-strong mx-4 mt-3 flex flex-col gap-1 rounded-2xl p-3">
              {links.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  className={({ isActive }) =>
                    clsx("rounded-xl px-4 py-3 text-sm font-medium", isActive ? "bg-white/[0.08] text-white" : "text-slate-300")
                  }
                >
                  {l.label}
                </NavLink>
              ))}
              <div className="my-2 h-px bg-white/5" />
              {user ? (
                <>
                  <NavLink to="/profile" className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-slate-300">
                    <Avatar name={user.name} url={user.avatar_url} size={26} /> Profile & settings
                  </NavLink>
                  <button onClick={doLogout} className="rounded-xl px-4 py-3 text-left text-sm text-rose-300">
                    Sign out
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" to="/login">
                    Log in
                  </Button>
                  <Button to="/signup">Sign up</Button>
                </div>
              )}
              <Button className="mt-2" to="/scanner" icon={<ScanFace className="h-4 w-4" />}>
                Start Mood Analysis
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
