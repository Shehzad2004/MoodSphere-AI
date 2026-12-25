import { CheckCircle2, Mail, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button, Input } from "@/components/ui";
import { useTitle } from "@/hooks/useMisc";
import { api } from "@/services/api";
import { AuthShell } from "./AuthShell";

export default function ForgotPassword() {
  useTitle("Forgot password");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<{ message: string; dev?: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const r = await api.forgotPassword(email.trim());
      setDone({ message: r.message, dev: r.dev_reset_url });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle={<>Remembered it? <Link to="/login" className="text-cyan-300 hover:underline">Back to login</Link></>}>
      {done ? (
        <div className="text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-300" />
          <p className="mt-4 text-sm text-slate-300">{done.message}</p>
          {done.dev && (
            <div className="mt-5 rounded-2xl border border-amber-300/20 bg-amber-400/5 p-4 text-left text-xs text-amber-100">
              <p className="font-semibold">Development mode</p>
              <p className="mt-1 text-amber-100/80">Email isn't configured on the server, so here's the reset link (it's also printed in the backend console):</p>
              <a href={done.dev} className="mt-2 block break-all text-cyan-300 underline">{done.dev}</a>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} icon={<Mail className="h-4 w-4" />} required />
          {error && <p className="text-sm text-rose-300" role="alert">{error}</p>}
          <Button type="submit" className="w-full" size="lg" loading={loading} icon={<Send className="h-4 w-4" />}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
