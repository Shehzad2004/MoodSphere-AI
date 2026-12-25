import { KeyRound, Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Input } from "@/components/ui";
import { useToast } from "@/context/ToastContext";
import { useTitle } from "@/hooks/useMisc";
import { api } from "@/services/api";
import { AuthShell } from "./AuthShell";

export default function ResetPassword() {
  useTitle("Choose a new password");
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const toast = useToast();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pw !== confirm) return setError("Passwords don't match.");
    setLoading(true);
    try {
      await api.resetPassword(token, pw);
      toast.success("Password reset", "You can now log in with your new password.");
      navigate("/login");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Choose a new password" subtitle={<Link to="/login" className="text-cyan-300 hover:underline">Back to login</Link>}>
      {!token ? (
        <p className="text-sm text-rose-300">
          This page needs a reset link. <Link to="/forgot-password" className="underline">Request a new one</Link>.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Input label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} icon={<Lock className="h-4 w-4" />} minLength={8} required hint="8+ characters with a letter and a number" />
          <Input label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} icon={<Lock className="h-4 w-4" />} required />
          {error && <p className="text-sm text-rose-300" role="alert">{error}</p>}
          <Button type="submit" className="w-full" size="lg" loading={loading} icon={<KeyRound className="h-4 w-4" />}>
            Reset password
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
