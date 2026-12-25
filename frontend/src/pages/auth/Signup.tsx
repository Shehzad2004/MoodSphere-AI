import { Lock, Mail, Sparkles, User } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Input, Toggle } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useTitle } from "@/hooks/useMisc";
import { AuthShell } from "./AuthShell";

function strength(p: string) {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[a-zA-Z]/.test(p) && /\d/.test(p)) s++;
  if (/[^a-zA-Z0-9]/.test(p)) s++;
  return s;
}

export default function Signup() {
  useTitle("Create account");
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [consent, setConsent] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = strength(form.password);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirm) return setError("Passwords don't match.");
    if (!/[a-zA-Z]/.test(form.password) || !/\d/.test(form.password) || form.password.length < 8)
      return setError("Password needs at least 8 characters, including a letter and a number.");
    setLoading(true);
    try {
      const u = await register({ name: form.name.trim(), email: form.email.trim(), password: form.password, save_history: consent });
      toast.success(`Welcome, ${u.name.split(" ")[0]}!`, "Your account is ready.");
      navigate("/scanner");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Create your account" subtitle={<>Already have one? <Link to="/login" className="text-cyan-300 hover:underline">Log in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} icon={<User className="h-4 w-4" />} minLength={2} required />
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} icon={<Mail className="h-4 w-4" />} required />
        <div>
          <Input label="Password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} icon={<Lock className="h-4 w-4" />} required />
          <div className="mt-2 flex gap-1.5" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i < s ? (s <= 1 ? "bg-rose-400" : s === 2 ? "bg-amber-300" : "bg-emerald-400") : "bg-white/10"}`} />
            ))}
          </div>
        </div>
        <Input label="Confirm password" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} icon={<Lock className="h-4 w-4" />} required />
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <Toggle
            checked={consent}
            onChange={setConsent}
            label="Save my analysis results"
            description="Stores only the expression, confidence and time of snapshots you capture — never images. You can change this or delete everything later."
          />
        </div>
        {error && <p className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-200" role="alert">{error}</p>}
        <Button type="submit" className="w-full" size="lg" loading={loading} icon={<Sparkles className="h-4 w-4" />}>
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}
