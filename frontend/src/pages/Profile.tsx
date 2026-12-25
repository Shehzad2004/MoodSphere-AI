import { Camera, KeyRound, Loader2, Mail, Save, ShieldCheck, Trash2, Upload, User as UserIcon, Video } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "@/components/layout/Navbar";
import { Button, ConfirmModal, GlassCard, Input, Toggle } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useTitle } from "@/hooks/useMisc";
import { PageShell } from "@/layouts/MainLayout";
import { api } from "@/services/api";
import { formatDateTime } from "@/utils/emotions";

type CamPerm = "granted" | "denied" | "prompt" | "unknown";

export default function Profile() {
  useTitle("Profile & settings");
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePw, setDeletePw] = useState("");
  const [busy, setBusy] = useState(false);
  const [camPerm, setCamPerm] = useState<CamPerm>("unknown");

  useEffect(() => {
    if (!navigator.permissions?.query) return;
    navigator.permissions
      .query({ name: "camera" as PermissionName })
      .then((s) => {
        setCamPerm(s.state as CamPerm);
        s.onchange = () => setCamPerm(s.state as CamPerm);
      })
      .catch(() => setCamPerm("unknown"));
  }, []);

  if (!user) return null;
  const dirty = name.trim() !== user.name || email.trim().toLowerCase() !== user.email;

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      setUser(await api.updateProfile({ name: name.trim(), email: email.trim() }));
      toast.success("Profile updated");
    } catch (err) {
      toast.error("Couldn't update profile", (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const onAvatar = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) return toast.error("Image too large", "Please choose an image under 2 MB.");
    setUploading(true);
    try {
      setUser(await api.uploadAvatar(f));
      toast.success("Profile picture updated");
    } catch (err) {
      toast.error("Upload failed", (err as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removeAvatar = async () => {
    try {
      setUser(await api.removeAvatar());
      toast.info("Profile picture removed");
    } catch (err) {
      toast.error("Couldn't remove picture", (err as Error).message);
    }
  };

  const toggleHistory = async (v: boolean) => {
    setHistoryBusy(true);
    try {
      setUser(await api.updateProfile({ save_history: v }));
      toast.success(v ? "History saving enabled" : "History saving disabled", v ? "Snapshots you capture will be saved (results only, never images)." : "New results won't be stored. Existing records are kept until you clear them.");
    } catch (err) {
      toast.error("Couldn't change setting", (err as Error).message);
    } finally {
      setHistoryBusy(false);
    }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (pw.next !== pw.confirm) return setPwError("New passwords don't match.");
    setPwBusy(true);
    try {
      await api.changePassword(pw.current, pw.next);
      setPw({ current: "", next: "", confirm: "" });
      toast.success("Password changed");
    } catch (err) {
      setPwError((err as Error).message);
    } finally {
      setPwBusy(false);
    }
  };

  const clearHistory = async () => {
    setBusy(true);
    try {
      const r = await api.clearHistory();
      toast.success("History cleared", `${r.deleted} record(s) deleted.`);
      setClearOpen(false);
    } catch (err) {
      toast.error("Couldn't clear history", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    setBusy(true);
    try {
      await api.deleteAccount(deletePw);
      await logout();
      toast.success("Account deleted", "All your data has been removed.");
      navigate("/");
    } catch (err) {
      toast.error("Couldn't delete account", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const camText: Record<CamPerm, string> = {
    granted: "Allowed for this site",
    denied: "Blocked — change it in your browser's site settings",
    prompt: "Not decided yet — you'll be asked when you start the scanner",
    unknown: "Your browser doesn't report camera permission",
  };

  return (
    <PageShell className="max-w-5xl">
      <div className="mb-8">
        <span className="chip mb-3 border-cyan-400/25 text-cyan-200">
          <UserIcon className="h-3.5 w-3.5" /> Profile & settings
        </span>
        <h1 className="text-3xl font-bold text-white sm:text-4xl">Your account</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <GlassCard className="flex flex-col items-center self-start text-center lg:sticky lg:top-28">
          <div className="relative">
            <div className="absolute -inset-2 animate-spin-slow rounded-full border border-dashed border-cyan-300/30" />
            <Avatar name={user.name} url={user.avatar_url} size={112} />
            {uploading && (
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-ink-950/60">
                <Loader2 className="h-6 w-6 animate-spin text-cyan-300" />
              </span>
            )}
          </div>
          <h2 className="mt-5 font-display text-xl font-semibold text-white">{user.name}</h2>
          <p className="text-sm text-slate-400">{user.email}</p>
          <p className="mt-1 text-xs text-slate-500">Member since {formatDateTime(user.created_at)}</p>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => onAvatar(e.target.files?.[0])} />
          <div className="mt-5 flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()} icon={<Upload className="h-4 w-4" />}>
              {user.avatar_url ? "Change photo" : "Upload photo"}
            </Button>
            {user.avatar_url && (
              <Button size="sm" variant="ghost" onClick={removeAvatar} aria-label="Remove photo" icon={<Trash2 className="h-4 w-4" />} />
            )}
          </div>
        </GlassCard>

        <div className="space-y-6">
          <GlassCard>
            <h3 className="font-semibold text-white">Account settings</h3>
            <form onSubmit={saveProfile} className="mt-5 grid gap-4 sm:grid-cols-2">
              <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} icon={<UserIcon className="h-4 w-4" />} minLength={2} maxLength={80} required />
              <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} icon={<Mail className="h-4 w-4" />} required />
              <div className="sm:col-span-2">
                <Button type="submit" disabled={!dirty} loading={saving} icon={<Save className="h-4 w-4" />}>
                  Save changes
                </Button>
              </div>
            </form>
          </GlassCard>

          <GlassCard>
            <h3 className="flex items-center gap-2 font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-cyan-300" /> Privacy settings
            </h3>
            <div className="mt-5 space-y-5">
              <Toggle
                checked={user.save_history}
                onChange={toggleHistory}
                disabled={historyBusy}
                label="Save analysis history"
                description="When on, snapshots you capture save the predicted expression, confidence and time. Webcam images and video are never stored."
              />
              <div className="flex items-start gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-4">
                <Video className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" />
                <div>
                  <p className="text-sm font-medium text-slate-100">Camera permission</p>
                  <p className="mt-0.5 text-xs text-slate-400">{camText[camPerm]}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-500">
                    The camera is only used while the scanner is open. Live face tracking (MediaPipe) runs in your browser;
                    single frames are sent to the server for expression analysis and discarded right after.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" size="sm" onClick={() => setClearOpen(true)} icon={<Trash2 className="h-4 w-4" />}>
                  Clear analysis history
                </Button>
                <Button variant="ghost" size="sm" to="/privacy" icon={<Camera className="h-4 w-4" />}>
                  Privacy details
                </Button>
              </div>
            </div>
          </GlassCard>

          <GlassCard>
            <h3 className="flex items-center gap-2 font-semibold text-white">
              <KeyRound className="h-4 w-4 text-cyan-300" /> Change password
            </h3>
            <form onSubmit={changePassword} className="mt-5 grid gap-4 sm:grid-cols-3">
              <Input label="Current" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required />
              <Input label="New" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} minLength={8} required hint="8+ chars, a letter and a number" />
              <Input label="Confirm" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required />
              {pwError && <p className="text-sm text-rose-300 sm:col-span-3">{pwError}</p>}
              <div className="sm:col-span-3">
                <Button type="submit" variant="secondary" loading={pwBusy}>
                  Update password
                </Button>
              </div>
            </form>
          </GlassCard>

          <GlassCard className="border-rose-500/20">
            <h3 className="font-semibold text-rose-200">Danger zone</h3>
            <p className="mt-1 text-sm text-slate-400">Permanently delete your account, profile picture and all saved analyses.</p>
            <Button className="mt-4" variant="danger" onClick={() => setDeleteOpen(true)} icon={<Trash2 className="h-4 w-4" />}>
              Delete account
            </Button>
          </GlassCard>
        </div>
      </div>

      <ConfirmModal
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={clearHistory}
        loading={busy}
        title="Clear analysis history?"
        message="All saved analyses will be permanently deleted. This can't be undone."
        confirmLabel="Clear history"
      />
      <ConfirmModal
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setDeletePw("");
        }}
        onConfirm={deleteAccount}
        loading={busy}
        title="Delete your account?"
        message="This permanently deletes your account and all associated data. Enter your password to confirm."
        confirmLabel="Delete forever"
      >
        <Input className="mt-4" label="Password" type="password" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} autoComplete="current-password" />
      </ConfirmModal>
    </PageShell>
  );
}
