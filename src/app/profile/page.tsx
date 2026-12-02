
"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Copy, Check, Share2, ChevronRight, Trophy, Target,
  Zap, Edit2, Save, X, Crown, Shield, Sword,
  Star, BarChart3, Flame, Swords, CheckCircle2, Timer,
  Lock, Eye, EyeOff, AlertTriangle,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { BRANCHES, PLAN_LABELS, getEffectiveStreak, type Branch } from "@/types";
import { update, ref, onValue } from "firebase/database";
import { db } from "@/lib/firebase";
import { format, formatDistanceToNow } from "date-fns";
import toast from "react-hot-toast";
import Link from "next/link";
import dynamic from "next/dynamic";

const Player = dynamic(() => import("@lottiefiles/react-lottie-player").then(m => m.Player), { ssr: false });

// ── All existing data constants (unchanged) ────────────────────────────────
const KODAMA_AVATARS: { seed: string; mood: string; label: string }[] = [
  { seed: "quantum7", mood: "happy", label: "Quantum" }, { seed: "nebula42", mood: "cool", label: "Nebula" },
  { seed: "phoenix8", mood: "cheeky", label: "Phoenix" }, { seed: "dragonX3", mood: "surprised", label: "Dragon" },
  { seed: "cosmos99", mood: "sleepy", label: "Cosmos" }, { seed: "aurora11", mood: "happy", label: "Aurora" },
  { seed: "titanZ5", mood: "cool", label: "Titan" }, { seed: "apexW7", mood: "cheeky", label: "Apex" },
  { seed: "nexus66", mood: "surprised", label: "Nexus" }, { seed: "cipherK2", mood: "sleepy", label: "Cipher" },
  { seed: "prism3X", mood: "happy", label: "Prism" }, { seed: "vortex18", mood: "cool", label: "Vortex" },
  { seed: "echo777", mood: "cheeky", label: "Echo" }, { seed: "fluxQ9", mood: "surprised", label: "Flux" },
  { seed: "nova555", mood: "sleepy", label: "Nova" }, { seed: "zenithM4", mood: "happy", label: "Zenith" },
  { seed: "orbitB6", mood: "cool", label: "Orbit" }, { seed: "pulseN1", mood: "cheeky", label: "Pulse" },
  { seed: "delta404", mood: "surprised", label: "Delta" }, { seed: "sigma2025", mood: "sleepy", label: "Sigma" },
];
const COLOR_PALETTE_OBJS = [
  { id: 0, label: "Violet", gradient: "7C3AED-4C1D95", hex: "#7C3AED" }, { id: 1, label: "Blue", gradient: "3B82F6-1E3A8A", hex: "#3B82F6" },
  { id: 2, label: "Cyan", gradient: "06B6D4-164E63", hex: "#06B6D4" }, { id: 3, label: "Emerald", gradient: "10B981-064E3B", hex: "#10B981" },
  { id: 4, label: "Lime", gradient: "84CC16-365314", hex: "#84CC16" }, { id: 5, label: "Amber", gradient: "F59E0B-78350F", hex: "#F59E0B" },
  { id: 6, label: "Orange", gradient: "F97316-7C2D12", hex: "#F97316" }, { id: 7, label: "Red", gradient: "EF4444-7F1D1D", hex: "#EF4444" },
  { id: 8, label: "Rose", gradient: "F43F5E-881337", hex: "#F43F5E" }, { id: 9, label: "Pink", gradient: "EC4899-831843", hex: "#EC4899" },
  { id: 10, label: "Fuchsia", gradient: "D946EF-701A75", hex: "#D946EF" }, { id: 11, label: "Indigo", gradient: "6366F1-312E81", hex: "#6366F1" },
  { id: 12, label: "Teal", gradient: "2DD4BF-134E4A", hex: "#2DD4BF" }, { id: 13, label: "Slate", gradient: "64748B-1E293B", hex: "#64748B" },
  { id: 14, label: "Gold", gradient: "F4C54A-92400E", hex: "#F4C54A" }, { id: 15, label: "Neon", gradient: "22D3EE-4F46E5", hex: "#22D3EE" },
];
const KODAMA_LABELS = KODAMA_AVATARS.map(a => a.label);

function KodamaAvatar({ id, colorId = 0, size = 80, animate = true, className = "" }: { id: number; colorId?: number; size?: number; animate?: boolean; className?: string }) {
  const av = KODAMA_AVATARS[id % KODAMA_AVATARS.length];
  const col = COLOR_PALETTE_OBJS[colorId % COLOR_PALETTE_OBJS.length];
  const anims = animate ? "&animations=blink,float" : "";
  return <img src={`https://api.kodama.sh/kodama?name=${encodeURIComponent(av.seed)}&size=${size}&shape=circle&mood=${av.mood}&detailLevel=full&gradients=${col.gradient}${anims}`} width={size} height={size} alt={av.label} className={`rounded-full ${className}`} loading="lazy" />;
}

// ── Plan styles ────────────────────────────────────────────────────────────
const PLAN_STYLE: Record<string, { glow: string; border: string; badge: string; accent: string; icon: any }> = {
  "basic": { glow: "shadow-[0_0_24px_rgba(148,163,184,0.15)]", border: "border-slate-700/40", badge: "bg-slate-800/60 text-slate-300 border-slate-700/40", accent: "#94a3b8", icon: Target },
  "plus":  { glow: "shadow-[0_0_32px_rgba(140,135,245,0.18)]", border: "border-indigo-700/40", badge: "bg-indigo-900/50 text-indigo-300 border-indigo-700/40", accent: "#5B54D6", icon: Star },
  "pro":   { glow: "shadow-[0_0_40px_rgba(167,139,250,0.2)]",  border: "border-violet-700/40",badge: "bg-violet-900/50 text-violet-300 border-violet-700/40", accent: "#7C3AED", icon: Crown },
  "free":  { glow: "",                                         border: "border-white/5",      badge: "bg-white/5 text-slate-400 border-white/10",        accent: "#475569", icon: Target },
};

// ── Divider ────────────────────────────────────────────────────────────────
function Divider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 py-1">
      <div className="flex-1 h-px bg-white/5" />
      <span className="text-[10px] font-semibold tracking-[0.18em] uppercase text-slate-600">{label}</span>
      <div className="flex-1 h-px bg-white/5" />
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────
export default function ProfilePage() {
  const router = useRouter();
  const { user, userData, effectivePlan, refreshUserData, getIdToken, linkEmailPassword, hasPasswordProvider } = useAuth();
  const uid = user?.uid;

  // ── All state (unchanged) ──
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(userData?.profile?.name || "");
  const [branch, setBranch] = useState<Branch>(userData?.profile?.branch || "CME");
  const [iconId, setIconId] = useState<number>(userData?.profile?.iconId ?? 0);
  const [colorId, setColorId] = useState<number>(userData?.profile?.colorId ?? 0);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [challenges, setChallenges] = useState<any[]>([]);
  const [responding, setResponding] = useState<string | null>(null);

  // ── Set-password (account linking) state ──
  const [showSetPassword, setShowSetPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPw, setShowNewPw] = useState(false);
  const [linkingPw, setLinkingPw] = useState(false);

  // ── All derived values (unchanged) ──
  const referralCode = userData?.referral?.code;
  const referralStatus = userData?.referral?.status;
  const plan = userData?.plan;
  // Derived, not the raw stored value — see getEffectiveStreak in @/types
  // for why the raw `current` field goes stale once a day is missed.
  const streak = getEffectiveStreak(userData?.streak);
  const profile = userData?.profile;
  const expiresAt = plan?.expiresAt ? new Date(plan.expiresAt) : null;
  const isActive = expiresAt ? expiresAt > new Date() : false;
  const ps = PLAN_STYLE[effectivePlan] ?? PLAN_STYLE["free"];
  const PlanIcon = ps.icon;

  const tests = userData?.progress?.tests;
  const testsDone = useMemo(
    () => Object.values(tests || {}).filter((t: any) => t.status === "completed").length,
    [tests]
  );
  const avgAccuracy = useMemo(() => {
    const done = Object.values(tests || {}).filter((t: any) => t.status === "completed" && typeof t.accuracy === "number");
    if (!done.length) return null;
    return Math.round(done.reduce((s: number, t: any) => s + t.accuracy, 0) / done.length);
  }, [tests]);

  // ── All effects & handlers (unchanged) ──
  const loadChallenges = useCallback(async () => {
    if (!getIdToken) return;
    try {
      const token = await getIdToken();
      const res = await fetch("/api/challenge", { headers: { Authorization: `Bearer ${token}` } });
      setChallenges((await res.json()).challenges || []);
    } catch { }
  }, [getIdToken]);

  useEffect(() => { loadChallenges(); }, [loadChallenges]);

  useEffect(() => {
    if (!uid) return;
    return onValue(ref(db, `2027users/${uid}/notifications`), snap => {
      if (!snap.exists()) return;
      const recent: any[] = [];
      snap.forEach(c => { recent.push(c.val()); });
      recent.filter(n => !n.read && n.createdAt > Date.now() - 15_000 && (n.type === "challenge_result" || n.type === "challenge_invite"))
        .forEach(() => loadChallenges());
    });
  }, [uid, loadChallenges]);

  const openEditor = () => { setEditing(true); setShowPicker(false); setName(profile?.name || ""); setBranch(profile?.branch || "CME"); setIconId(profile?.iconId ?? 0); setColorId(profile?.colorId ?? 0); };
  const cancelEdit = () => { setEditing(false); setShowPicker(false); };
  const save = async () => {
    if (!user) return; setSaving(true);
    try {
      await update(ref(db, `2027users/${user.uid}/profile`), { name, branch, iconId, colorId });
      await refreshUserData(); setEditing(false); setShowPicker(false); toast.success("Profile updated!");
    } catch { toast.error("Save failed"); } finally { setSaving(false); }
  };
  const copyCode = () => { if (!referralCode) return; navigator.clipboard.writeText(referralCode); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Code copied!"); };
  const handleSetPassword = async () => {
    if (newPassword.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    setLinkingPw(true);
    try {
      await linkEmailPassword(newPassword);
      toast.success("Password set! You can now log in with email + password too.");
      setShowSetPassword(false);
      setNewPassword("");
    } catch (err: any) {
      const msg = err?.code === "auth/requires-recent-login"
        ? "For security, please sign out and sign back in with Google, then try again."
        : err?.code === "auth/credential-already-in-use" || err?.code === "auth/email-already-in-use"
          ? "This email is already linked to a password on another account."
          : "Couldn't set password. Try again.";
      toast.error(msg);
    } finally {
      setLinkingPw(false);
    }
  };
  const shareCode = () => {
    const text = `🎯 Preparing for ECET 2027? I'm using JustKnown!\nUse my code: ${referralCode}\nYou get free access, I get Plus — win-win 🔥\n👉 JustKnown.vercel.app`;
    if (navigator.share) navigator.share({ title: "JustKnown ECET 2027", text }); else { navigator.clipboard.writeText(text); toast.success("Share text copied!"); }
  };
  const respond = async (challengeId: string, action: "accept" | "decline") => {
    setResponding(challengeId);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/challenge/respond", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ challengeId, action }) });
      const data = await res.json();
      if (data.success) {
        if (action === "accept") { toast.success("Accepted! Take the test now."); router.push(`/test/${data.testId}?challenge=${challengeId}`); }
        else { toast("Declined."); loadChallenges(); }
      } else toast.error(data.error || "Failed");
    } finally { setResponding(null); }
  };

  const displayId = editing ? iconId : (profile?.iconId ?? 0);
  const displayColorId = editing ? colorId : (profile?.colorId ?? 0);
  const pendingChallenges = challenges.filter(c => c.challengedUid === uid && c.status === "waiting_response");
  const completedChallenges = challenges.filter(c => ["completed", "declined", "expired"].includes(c.status)).slice(0, 3);
  const wins = completedChallenges.filter(c => c.winnerUid === uid).length;
  const total = completedChallenges.length;

  // ── Stats config ──
  const stats = [
    { icon: Target,   label: "Tests Done",   value: String(testsDone),                          sub: "completed",     color: "#3b82f6" },
    { icon: Flame,    label: "Streak",        value: String(streak.current),                     sub: streak.status === "at-risk" ? "complete today!" : "days in a row", color: streak.status === "at-risk" ? "#f59e0b" : "#f97316", lottie: "https://assets2.lottiefiles.com/packages/lf20_i8nnvwf8.json", atRisk: streak.status === "at-risk" },
    { icon: Trophy,   label: "Best Streak",   value: String(streak.best),                        sub: "personal best", color: "#eab308" },
    { icon: BarChart3,label: "Accuracy",      value: avgAccuracy !== null ? `${avgAccuracy}%` : "—", sub: "avg score",  color: "#22c55e" },
  ];

  return (
    <DashboardLayout>
      <div className="max-w-2xl mx-auto pb-16 space-y-1">

        {/* ── HERO CARD ─────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className={`profile-themed-card relative overflow-hidden rounded-3xl border ${ps.border} ${ps.glow} mb-5`}
          style={{ background: "linear-gradient(145deg, rgba(15,20,40,0.95) 0%, rgba(8,9,12,0.98) 100%)" }}
        >
          {/* Ambient glow blob */}
          <div
            className="absolute -top-20 -right-20 w-72 h-72 rounded-full blur-3xl opacity-10 pointer-events-none"
            style={{ background: ps.accent }}
          />
          {/* Thin top accent line */}
          <div className="absolute top-0 left-0 right-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${ps.accent}60, transparent)` }} />

          <div className="relative z-10 p-6">

            {/* Avatar + name row */}
            <div className="flex items-start gap-5 mb-5">

              {/* Avatar */}
              <div className="relative flex-shrink-0">
                <button
                  onClick={() => editing ? setShowPicker(v => !v) : openEditor()}
                  className="group block relative"
                  title="Change avatar"
                >
                  <div
                    className="absolute -inset-2 rounded-[24px] blur-md opacity-30"
                    style={{ background: `linear-gradient(135deg, ${ps.accent}, transparent)` }}
                  />
                  <div className="relative rounded-[20px] overflow-hidden border border-white/10 bg-navy-800 shadow-2xl">
                    <KodamaAvatar id={displayId} colorId={displayColorId} size={88} animate />
                  </div>
                  <div className="absolute inset-0 rounded-[20px] bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm">
                    <Edit2 className="w-5 h-5 text-white" />
                  </div>
                </button>
              </div>

              {/* Name + meta */}
              <div className="flex-1 min-w-0 pt-1">
                {editing
                  ? <input
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="input-dark text-lg font-bold rounded-xl mb-2.5 w-full"
                      placeholder="Your name"
                      autoFocus
                    />
                  : <h1 className="font-heading font-extrabold text-xl text-white leading-tight truncate mb-1">
                      {profile?.name || "Student"}
                    </h1>
                }
                <p className="text-slate-600 text-xs truncate mb-2.5">{profile?.email || user?.email}</p>

                {/* Plan badge */}
                <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${ps.badge}`}>
                  <PlanIcon className="w-3 h-3" />
                  {PLAN_LABELS[effectivePlan as keyof typeof PLAN_LABELS] || "Free Plan"}
                </div>
              </div>

              {/* Edit / save controls */}
              <div className="flex-shrink-0">
                {!editing
                  ? <button onClick={openEditor} className="btn-ghost py-1.5 px-3 text-xs rounded-xl flex items-center gap-1.5 hover:text-white transition-colors">
                      <Edit2 className="w-3.5 h-3.5" /> Edit
                    </button>
                  : <div className="flex flex-col gap-2">
                      <button onClick={save} disabled={saving} className="btn-primary py-1.5 px-3 text-xs flex items-center gap-1.5 rounded-xl">
                        {saving ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save
                      </button>
                      <button onClick={cancelEdit} className="btn-ghost py-1.5 px-3 text-xs rounded-xl flex items-center gap-1.5">
                        <X className="w-3.5 h-3.5" /> Cancel
                      </button>
                    </div>
                }
              </div>
            </div>

            {/* Branch selector (edit mode) */}
            <AnimatePresence>
              {editing && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="mb-4">
                    <label className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold mb-1.5 block">Branch</label>
                    <select value={branch} onChange={e => setBranch(e.target.value as Branch)} className="input-dark text-sm rounded-xl w-full">
                      {BRANCHES.map(b => <option key={b.id} value={b.id}>{b.id} — {b.name}</option>)}
                    </select>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Branch display (view mode) */}
            {!editing && (
              <div className="flex items-center gap-2.5 pt-1 border-t border-white/5 flex-wrap">
                <span className="text-[10px] text-slate-600 uppercase tracking-widest font-semibold">Branch</span>
                <span className="text-xs text-slate-300 font-semibold bg-white/5 px-2.5 py-1 rounded-lg border border-white/8">
                  {profile?.branch || "—"}
                </span>
                {expiresAt && isActive && (
                  <span className="text-[10px] text-slate-600 ml-auto">
                    expires {format(expiresAt, "d MMM yyyy")}
                  </span>
                )}
              </div>
            )}

            {/* Avatar picker */}
            <AnimatePresence>
              {showPicker && editing && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="mt-5 pt-5 border-t border-white/5">
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold mb-3">Accent color</p>
                    <div className="mb-5 flex flex-wrap gap-2">
                      {COLOR_PALETTE_OBJS.map(c => (
                        <button key={c.id} onClick={() => setColorId(c.id)} title={c.label}
                          className={`w-6 h-6 rounded-full transition-all duration-150 ${colorId === c.id ? "ring-2 ring-white ring-offset-2 ring-offset-black scale-125" : "opacity-60 hover:opacity-100 hover:scale-110"}`}
                          style={{ background: c.hex }}
                        />
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold mb-3">Choose Kodama</p>
                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                      {KODAMA_AVATARS.map((_, i) => (
                        <button key={i} onClick={() => setIconId(i)} title={KODAMA_LABELS[i]}
                          className={`relative rounded-full overflow-hidden border-2 transition-all duration-150 ${iconId === i ? "border-electric scale-110 shadow-[0_0_12px_rgba(59,130,246,0.5)]" : "border-white/10 opacity-60 hover:opacity-100 hover:scale-105"}`}>
                          <KodamaAvatar id={i} colorId={colorId} size={48} animate={iconId === i} />
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-600 mt-3">Powered by <a href="https://www.kodama.sh" target="_blank" rel="noreferrer" className="text-electric underline">kodama.sh</a></p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {editing && (
              <button onClick={() => setShowPicker(v => !v)} className="mt-4 text-xs text-electric flex items-center gap-1.5 hover:text-blue-300 transition-colors">
                {showPicker ? "Hide avatar picker ↑" : "Change avatar ✨"}
              </button>
            )}
          </div>
        </motion.div>

        {/* ── SECURITY CARD (only shown when email/password login isn't set up yet) ── */}
        {!hasPasswordProvider && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-2xl p-5 mb-5 border border-white/5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-electric/10 border border-electric/20 flex items-center justify-center flex-shrink-0">
                <Lock className="w-4 h-4 text-electric" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white">Set a password</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Your account currently only signs in with Google. Add a password to also log in with email — same account, same data.
                </p>

                {!showSetPassword ? (
                  <button onClick={() => setShowSetPassword(true)} className="btn-ghost py-1.5 px-3 text-xs rounded-xl mt-3">
                    Set a password
                  </button>
                ) : (
                  <div className="mt-3 space-y-2">
                    <div className="relative max-w-xs">
                      <input
                        type={showNewPw ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="input-dark pr-10 text-sm"
                        placeholder="New password (min 8 characters)"
                      />
                      <button type="button" onClick={() => setShowNewPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white">
                        {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={handleSetPassword} disabled={linkingPw} className="btn-primary py-1.5 px-3 text-xs rounded-xl flex items-center gap-1.5">
                        {linkingPw ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        Save password
                      </button>
                      <button onClick={() => { setShowSetPassword(false); setNewPassword(""); }} className="btn-ghost py-1.5 px-3 text-xs rounded-xl">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* ── STATS ROW ─────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 + i * 0.06, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="profile-themed-card relative overflow-hidden rounded-2xl border border-white/5 p-4"
              style={{ background: "rgba(255,255,255,0.02)" }}
            >
              <div className="absolute top-0 left-0 right-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${s.color}50, transparent)` }} />
              <div className="flex items-center justify-between mb-3">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${s.color}18` }}>
                  <s.icon className="w-3.5 h-3.5" style={{ color: s.color }} />
                </div>
                {s.lottie && streak.status !== "expired" && streak.status !== "none" && (
                  <Player autoplay loop src={s.lottie} style={{ height: 26, width: 26 }} />
                )}
                {(s as any).atRisk && (
                  <span title="Complete today's test or you'll lose this streak">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  </span>
                )}
              </div>
              <div className="font-heading font-extrabold text-2xl leading-none mb-1" style={{ color: s.color }}>
                {s.value}
              </div>
              <div className="text-slate-400 text-[11px] font-medium">{s.label}</div>
              <div className="text-slate-600 text-[10px] mt-0.5">{s.sub}</div>
            </motion.div>
          ))}
        </div>

        <Divider label="Battle Arena" />

        {/* ── CHALLENGE ARENA ───────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="profile-themed-card relative overflow-hidden rounded-2xl border border-red-900/30 mb-5"
          style={{ background: "linear-gradient(145deg, rgba(127,29,29,0.08) 0%, rgba(8,9,12,0.95) 60%)" }}
        >
          <div className="absolute top-0 left-0 right-0 h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(239,68,68,0.4), transparent)" }} />

          {/* Header */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/5">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-red-900/40 border border-red-700/30 flex items-center justify-center">
                <Swords className="w-3.5 h-3.5 text-red-400" />
              </div>
              <span className="text-white font-bold text-sm">Challenge Arena</span>
              {total > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/5 text-slate-400">
                  {wins}W — {total - wins}L
                </span>
              )}
            </div>
            <Link href="/challenge" className="text-[11px] font-bold text-red-400 hover:text-red-300 transition flex items-center gap-1">
              Arena <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="p-4 space-y-3">
            {/* Pending invites */}
            {pendingChallenges.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[10px] uppercase tracking-widest text-amber-400 font-bold flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
                  </span>
                  Needs your response
                </p>
                {pendingChallenges.map(ch => {
                  const hoursLeft = Math.max(0, Math.floor((ch.expiresAt - Date.now()) / 3_600_000));
                  return (
                    <div key={ch.id} className="rounded-2xl p-4 border border-amber-800/25" style={{ background: "rgba(245,158,11,0.06)" }}>
                      <div className="flex items-center gap-3 mb-3.5">
                        <KodamaAvatar id={ch.challengerIconId ?? 0} colorId={ch.challengerColorId ?? 0} size={40} />
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-sm font-bold">
                            <span className="text-amber-300">{ch.challengerName}</span> challenged you
                          </p>
                          <p className="text-slate-500 text-xs truncate mt-0.5">{ch.testTitle}</p>
                          <p className="text-amber-700 text-[10px] flex items-center gap-1 mt-1">
                            <Timer className="w-2.5 h-2.5" />{hoursLeft}h to respond
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => respond(ch.id, "accept")}
                          disabled={responding === ch.id}
                          className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-1.5 disabled:opacity-50 transition-opacity"
                          style={{ background: "linear-gradient(135deg, #166534, #14532d)" }}
                        >
                          <CheckCircle2 className="w-4 h-4" /> Accept & Play
                        </button>
                        <button
                          onClick={() => respond(ch.id, "decline")}
                          disabled={responding === ch.id}
                          className="px-4 py-2.5 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-50 border border-red-900/40 text-red-400 hover:bg-red-900/20"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Recent results */}
            {completedChallenges.length > 0 ? (
              <div className="space-y-2">
                <p className="text-[10px] uppercase tracking-widest text-slate-600 font-bold">Recent Results</p>
                {completedChallenges.map(ch => {
                  const isMe = ch.challengerUid === uid;
                  const opp = isMe ? ch.challengedName : ch.challengerName;
                  const myScore = isMe ? ch.challengerScore : ch.challengedScore;
                  const oppScore = isMe ? ch.challengedScore : ch.challengerScore;
                  const won = ch.winnerUid === uid;
                  return (
                    <div key={ch.id} className="flex items-center gap-3 rounded-xl px-3.5 py-3 border"
                      style={{ background: won ? "rgba(16,185,129,0.05)" : "rgba(239,68,68,0.05)", borderColor: won ? "rgba(16,185,129,0.15)" : "rgba(239,68,68,0.1)" }}>
                      <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: won ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)" }}>
                        {won ? <Trophy className="w-4 h-4 text-emerald-400" /> : <Swords className="w-4 h-4 text-red-400" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-xs font-semibold truncate">vs {opp}</p>
                        <p className="text-slate-600 text-[10px] truncate mt-0.5">{ch.testTitle}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        {ch.status === "declined"
                          ? <p className="text-xs font-bold text-amber-400">Declined — Win</p>
                          : ch.status === "expired"
                          ? <p className="text-xs font-bold text-slate-500">Expired</p>
                          : <>
                              <p className={`text-xs font-bold ${won ? "text-emerald-400" : "text-red-400"}`}>{myScore ?? 0}% vs {oppScore ?? 0}%</p>
                              <p className={`text-[10px] ${won ? "text-emerald-700" : "text-red-700"}`}>{won ? "Won 🏆" : "Lost"}</p>
                            </>
                        }
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : pendingChallenges.length === 0 && (
              <div className="text-center py-6">
                <Swords className="w-8 h-8 text-slate-700 mx-auto mb-2" />
                <p className="text-slate-500 text-sm">No battles yet</p>
                <Link href="/challenge" className="text-electric text-xs font-bold mt-1 inline-block hover:text-blue-300 transition-colors">
                  Start your first battle →
                </Link>
              </div>
            )}
          </div>
        </motion.div>

        <Divider label="Plan & Referral" />

        {/* ── PLAN CARD ─────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.26, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className={`profile-themed-card relative overflow-hidden rounded-2xl border ${ps.border} ${ps.glow} p-4 flex items-center gap-4 mb-3`}
          style={{ background: "rgba(255,255,255,0.02)" }}
        >
          <div className="absolute top-0 left-0 right-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${ps.accent}50, transparent)` }} />
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center border flex-shrink-0 ${ps.badge}`}>
            <PlanIcon className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-heading font-bold text-white text-sm">
              {PLAN_LABELS[effectivePlan as keyof typeof PLAN_LABELS] || "Free Plan"}
            </div>
            {expiresAt && isActive
              ? <p className="text-slate-500 text-xs mt-0.5">{formatDistanceToNow(expiresAt)} remaining</p>
              : effectivePlan !== "free"
              ? <p className="text-red-400 text-xs mt-0.5">Plan expired — upgrade to continue</p>
              : <p className="text-slate-600 text-xs mt-0.5">Upgrade to unlock all features</p>
            }
          </div>
          <Link href="/pricing" className="flex items-center gap-1 text-electric text-xs font-bold hover:gap-2 transition-all flex-shrink-0">
            Upgrade <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </motion.div>

        {/* ── REFERRAL CARD ─────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.32, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="profile-themed-card relative overflow-hidden rounded-2xl border border-violet-800/25 p-5"
          style={{ background: "linear-gradient(145deg, rgba(109,40,217,0.06) 0%, rgba(8,9,12,0.97) 60%)" }}
        >
          <div className="absolute top-0 left-0 right-0 h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(139,92,246,0.5), transparent)" }} />
          <div className="absolute -bottom-12 -right-12 w-48 h-48 rounded-full blur-3xl opacity-8 pointer-events-none" style={{ background: "#A78BFA" }} />

          <div className="relative z-10">
            {/* Header */}
            <div className="flex items-start gap-3.5 mb-5">
              <div className="w-10 h-10 rounded-xl bg-violet-500/12 border border-violet-500/20 flex items-center justify-center text-lg flex-shrink-0">🎁</div>
              <div className="flex-1">
                <h2 className="font-heading font-bold text-white text-sm">Get Plus FREE</h2>
                <p className="text-slate-500 text-xs mt-1 leading-relaxed">Share your code. 1 friend joins → you get Plus automatically.</p>
              </div>
              {referralStatus === "activated" && (
                <Player autoplay loop={false} src="https://assets5.lottiefiles.com/packages/lf20_touohxv0.json" style={{ height: 44, width: 44, flexShrink: 0 }} />
              )}
            </div>

            {referralCode ? (
              <>
                {/* Code box */}
                <div className={`rounded-xl p-4 mb-3 border ${referralStatus === "activated" ? "bg-emerald-950/30 border-emerald-700/30" : "bg-white/3 border-dashed border-violet-600/30"}`}>
                  <p className="text-[10px] text-slate-600 uppercase tracking-widest font-semibold mb-2.5">Your Referral Code</p>
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <span className="font-mono font-black text-2xl sm:text-3xl text-white tracking-[0.12em]">{referralCode}</span>
                    <div className="flex gap-2">
                      <button
                        onClick={copyCode}
                        disabled={referralStatus === "activated"}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          referralStatus === "activated" ? "opacity-40 cursor-not-allowed bg-white/3 border-white/5 text-slate-600"
                          : copied ? "bg-emerald-900/40 border-emerald-700/40 text-emerald-300"
                          : "bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/8"
                        }`}
                      >
                        {copied ? <><Check className="w-3.5 h-3.5" /> Copied!</> : <><Copy className="w-3.5 h-3.5" /> Copy</>}
                      </button>
                      <button
                        onClick={shareCode}
                        disabled={referralStatus === "activated"}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                          referralStatus === "activated" ? "opacity-40 cursor-not-allowed bg-violet-900/20 border-violet-800/20 text-violet-700"
                          : "bg-violet-600 hover:bg-violet-500 text-white border-violet-500/40"
                        }`}
                      >
                        <Share2 className="w-3.5 h-3.5" /> Share
                      </button>
                    </div>
                  </div>
                </div>

                {/* Status pill */}
                <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${
                  referralStatus === "activated" ? "bg-emerald-950/30 border-emerald-800/30"
                  : referralStatus === "pending" ? "bg-amber-950/25 border-amber-800/25"
                  : "bg-white/2 border-white/5"
                }`}>
                  <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                    referralStatus === "activated" ? "bg-emerald-400 shadow-[0_0_10px_rgba(74,222,128,0.7)]"
                    : referralStatus === "pending" ? "bg-amber-400 animate-pulse shadow-[0_0_10px_rgba(251,191,36,0.5)]"
                    : "bg-slate-700"
                  }`} />
                  <div>
                    <p className={`text-sm font-bold ${
                      referralStatus === "activated" ? "text-emerald-400"
                      : referralStatus === "pending" ? "text-amber-400"
                      : "text-slate-300"
                    }`}>
                      {referralStatus === "activated" ? "✅ Plus Unlocked via Referral!"
                      : referralStatus === "pending" ? "🕐 Reward Pending — Code Used!"
                      : "⏳ Not activated — share your code!"}
                    </p>
                    <p className="text-slate-600 text-xs mt-0.5">
                      {referralStatus === "activated" ? "Your friend joined and you got Plus for free 🎉"
                      : referralStatus === "pending" ? "Your friend joined! Plus will activate once admin enables it."
                      : "1 friend joins → Plus lands in your account instantly"}
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-slate-500 text-sm">Select your branch first to get your referral code.</p>
            )}
          </div>
        </motion.div>

        {/* Footer */}
        {profile?.createdAt && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="text-center text-slate-700 text-[10px] pt-2 pb-1 tracking-widest uppercase"
          >
            Member since {format(new Date(profile.createdAt), "MMMM yyyy")} · justknown.vercel.app
          </motion.p>
        )}

      </div>
    </DashboardLayout>
  );
}
