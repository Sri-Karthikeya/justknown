
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Swords, Search, Trophy, XCircle, Loader2, RefreshCw,
  Zap, Users, Timer, X, Shield, CheckCircle2, Clock,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { type Challenge } from "@/types";
import { db as rtdb } from "@/lib/firebase";
import { ref, onValue } from "firebase/database";
import toast from "react-hot-toast";
import { createPortal } from "react-dom";
import PlusRouteRedirect from "@/components/PlusRouteRedirect";

// ── Kodama Avatar ─────────────────────────────────────────────────────────────
const KODAMA_AVATARS = [
  { seed: "quantum7", mood: "happy" }, { seed: "nebula42", mood: "cool" },
  { seed: "phoenix8", mood: "cheeky" }, { seed: "dragonX3", mood: "surprised" },
  { seed: "cosmos99", mood: "sleepy" }, { seed: "aurora11", mood: "happy" },
  { seed: "titanZ5", mood: "cool" }, { seed: "apexW7", mood: "cheeky" },
  { seed: "nexus66", mood: "surprised" }, { seed: "cipherK2", mood: "sleepy" },
  { seed: "prism3X", mood: "happy" }, { seed: "vortex18", mood: "cool" },
  { seed: "echo777", mood: "cheeky" }, { seed: "fluxQ9", mood: "surprised" },
  { seed: "nova555", mood: "sleepy" }, { seed: "zenithM4", mood: "happy" },
  { seed: "orbitB6", mood: "cool" }, { seed: "pulseN1", mood: "cheeky" },
  { seed: "delta404", mood: "surprised" }, { seed: "sigma2025", mood: "sleepy" },
];
const COLOR_PALETTE = [
  "7C3AED-4C1D95", "3B82F6-1E3A8A", "06B6D4-164E63", "10B981-064E3B",
  "84CC16-365314", "F59E0B-78350F", "F97316-7C2D12", "EF4444-7F1D1D",
  "F43F5E-881337", "EC4899-831843", "D946EF-701A75", "6366F1-312E81",
  "2DD4BF-134E4A", "64748B-1E293B", "F4C54A-92400E", "22D3EE-4F46E5",
];
function KodamaAvatar({ iconId = 0, colorId = 0, size = 44, name = "" }: { iconId?: number; colorId?: number; size?: number; name?: string }) {
  const av = KODAMA_AVATARS[iconId % KODAMA_AVATARS.length];
  const g = COLOR_PALETTE[colorId % COLOR_PALETTE.length];
  return <img src={`https://api.kodama.sh/kodama?name=${encodeURIComponent(av.seed)}&size=${size}&shape=circle&mood=${av.mood}&detailLevel=full&gradients=${g}`} width={size} height={size} alt={name || "avatar"} className="rounded-full flex-shrink-0" loading="lazy" />;
}

// ── Status helpers ─────────────────────────────────────────────────────────────
function statusLabel(ch: any, uid: string) {
  const isMe = ch.challengerUid === uid;
  switch (ch.status) {
    case "active": return isMe ? "Take your test now" : "Challenger is playing";
    case "waiting_response": return isMe ? "Waiting for opponent" : "You need to respond!";
    case "accepted": return isMe ? "Opponent is playing" : "Take your test now";
    case "completed": return "Completed";
    case "declined": return "Declined";
    case "expired": return "Expired";
    default: return ch.status;
  }
}
function canIPlay(ch: any, uid: string): boolean {
  if (ch.challengerUid === uid) return ch.status === "active" && !ch.challengerDone;
  if (ch.challengedUid === uid) return ch.status === "accepted" && !ch.challengedDone;
  return false;
}
function needsMyResponse(ch: any, uid: string): boolean {
  return ch.challengedUid === uid && ch.status === "waiting_response";
}

export default function ChallengePage() {
  return <PlusRouteRedirect><ChallengeContent /></PlusRouteRedirect>;
}

function ChallengeContent() {
  const router = useRouter();
  const { user, userData, effectivePlan, getIdToken } = useAuth();
  const uid = user?.uid;

  const [challenges, setChallenges] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"auto" | "find">("auto");

  // auto-match state
  const [matching, setMatching] = useState(false);
  const [matchResult, setMatchResult] = useState<any | null>(null); // { opponentName, testId, challengeId, ... }

  // find-player state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [challenging, setChallenging] = useState<string | null>(null);

  // respond state
  const [responding, setResponding] = useState<string | null>(null); // challengeId being responded to

  // ADD after:  const [responding, setResponding] = useState<string | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null); // ← ADD THIS


  useEffect(() => {

    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchResults([]);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);
  const loadChallenges = useCallback(async () => {
    try {
      const token = await getIdToken();
      const res = await fetch("/api/challenge", { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      setChallenges(data.challenges || []);
    } finally { setLoading(false); }
  }, [getIdToken]);

  useEffect(() => { loadChallenges(); }, [loadChallenges]);

  // ── Real-time notification listener ──────────────────────────────────────
  useEffect(() => {
    if (!uid) return;
    return onValue(ref(rtdb, `2027users/${uid}/notifications`), (snap) => {
      if (!snap.exists()) return;
      snap.forEach(child => {
        const n = child.val();
        if (!n.read && n.createdAt > Date.now() - 15_000) {
          if (n.type === "challenge_result" || n.type === "challenge_invite") {
            loadChallenges();
          }
        }
      });
    });
  }, [uid, loadChallenges]);

  // ── Auto Match ────────────────────────────────────────────────────────────
  const autoMatch = async () => {
    setMatching(true);
    setMatchResult(null);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/challenge/auto-match", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ branch: userData?.profile?.branch }),
      });
      const data = await res.json();
      if (data.noOpponents) { toast("No active opponents right now. Try again later!"); return; }
      if (data.matched) {
        setMatchResult(data);
        toast.success(`Matched with ${data.opponentName}! 🔥`);
        loadChallenges();
      }
    } catch { toast.error("Auto-match failed. Try again."); }
    finally { setMatching(false); }
  };

  // ── Find & Direct Challenge ───────────────────────────────────────────────
  const searchUsers = async (q = searchQuery) => {
    if (q.length < 2) return;
    setSearching(true);
    try {
      const token = await getIdToken();
      const res = await fetch(`/api/user/search?q=${encodeURIComponent(q)}`, { headers: { Authorization: `Bearer ${token}` } });
      setSearchResults((await res.json()).users || []);
    } finally { setSearching(false); }
  };

  const challengeUser = async (challengedUid: string, name: string) => {
    setChallenging(challengedUid);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ challengedUid }),
      });
      const data = await res.json();
      if (data.success) {
        setMatchResult({ ...data, opponentName: name, fromFind: true });
        setSearchQuery(""); setSearchResults([]);
        toast.success(`Challenged ${name}! Take the test now 🔥`);
        loadChallenges();
      } else { toast.error(data.error || "Failed"); }
    } finally { setChallenging(null); }
  };

  // ── Respond (accept / decline) ────────────────────────────────────────────
  const respond = async (challengeId: string, action: "accept" | "decline") => {
    setResponding(challengeId);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/challenge/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ challengeId, action }),
      });
      const data = await res.json();
      if (data.success) {
        if (action === "accept") {
          toast.success("Challenge accepted! Take the test now.");
          router.push(`/test/${data.testId}?challenge=${challengeId}`);
        } else {
          toast("Challenge declined.");
          loadChallenges();
        }
      } else { toast.error(data.error || "Failed"); }
    } finally { setResponding(null); }
  };

  const pending = challenges.filter(c => needsMyResponse(c, uid!));
  const active = challenges.filter(c => !needsMyResponse(c, uid!) && (c.status === "active" || c.status === "accepted" || c.status === "waiting_response"));
  const completed = challenges.filter(c => c.status === "completed" || c.status === "declined" || c.status === "expired");

  return (
    <DashboardLayout>
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-red-400/20 bg-red-400/8 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.22em] text-red-300 mb-3">
          <Swords className="w-3.5 h-3.5" /> Challenge Arena
        </div>
        <h1 className="font-heading font-extrabold text-3xl text-white">Battle other students</h1>
        <p className="text-slate-500 text-sm mt-1">System picks a random test — you play first, opponent gets notified after</p>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5">

        {/* ══ LEFT ══════════════════════════════════════════════════════ */}
        <div className="space-y-4">

          {/* Match result overlay */}
          <AnimatePresence>
            {matchResult && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -10 }}
                className="rounded-2xl border overflow-hidden"
                style={{ background: "linear-gradient(135deg,rgba(29,78,216,0.2),rgba(8,145,178,0.15))", borderColor: "rgba(59,130,246,0.35)" }}
              >
                <div className="p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <span className="text-2xl">⚔️</span>
                    <div>
                      <p className="text-white font-bold text-lg">Match found!</p>
                      <p className="text-slate-400 text-sm">You vs <span className="text-white font-semibold">{matchResult.opponentName}</span></p>
                    </div>
                    <button onClick={() => setMatchResult(null)} className="ml-auto text-slate-500 hover:text-white transition p-1"><X className="w-4 h-4" /></button>
                  </div>

                  <div className="rounded-xl p-3 mb-4" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)" }}>
                    <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-1">Test</p>
                    <p className="text-white font-semibold">{matchResult.testTitle}</p>
                    <p className="text-slate-400 text-xs mt-0.5">After you submit, opponent gets notified to accept or decline within 48h</p>
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
                    onClick={() => router.push(`/test/${matchResult.testId}?challenge=${matchResult.challengeId}`)}
                    className="w-full py-3.5 rounded-2xl font-bold text-white flex items-center justify-center gap-2"
                    style={{ background: "linear-gradient(135deg,#DC2626,#EA580C)", boxShadow: "0 6px 20px rgba(220,38,38,0.4)" }}
                  >
                    <Swords className="w-5 h-5" /> Start Test Now →
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Mode card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
            // REPLACE WITH:
            className="rounded-2xl border border-white/8"
            style={{ background: "linear-gradient(180deg,rgba(15,30,55,0.9),rgba(10,20,40,0.85))" }}
          >
            {/* Tabs */}
            <div className="flex border-b border-white/8 overflow-hidden rounded-t-2xl">
              {(["auto", "find"] as const).map(m => (
                <button key={m} onClick={() => setMode(m)}
                  className="relative flex-1 py-3.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  style={{ color: mode === m ? "#fff" : "#475569" }}
                >
                  {m === "auto" ? <><Zap className="w-4 h-4" />Auto Match</> : <><Search className="w-4 h-4" />Find Player</>}
                  {mode === m && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-0.5" style={{ background: "linear-gradient(90deg,#F2994A,#8C87F5)" }} />}
                </button>
              ))}
            </div>

            <div className="p-5">
              <AnimatePresence mode="wait">

                {/* AUTO MATCH */}
                {mode === "auto" && (
                  <motion.div key="auto" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }}>
                    <div className="text-center py-6">
                      <div className="w-20 h-20 rounded-3xl mx-auto mb-4 flex items-center justify-center" style={{ background: "linear-gradient(135deg,rgba(220,38,38,0.15),rgba(234,88,12,0.1))", border: "1px solid rgba(220,38,38,0.2)" }}>
                        <Swords className="w-9 h-9 text-red-400" />
                      </div>
                      <h2 className="text-white font-bold text-xl mb-2">Ready to battle?</h2>
                      <p className="text-slate-400 text-sm mb-6 max-w-sm mx-auto">
                        System picks a random opponent from active students and assigns a random test. You play first — opponent is notified after you submit.
                      </p>
                      <motion.button
                        whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }}
                        onClick={autoMatch} disabled={matching}
                        className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl font-bold text-white text-base disabled:opacity-50"
                        style={{ background: "linear-gradient(135deg,#1D4ED8,#0891B2)", boxShadow: "0 8px 24px rgba(29,78,216,0.45)" }}
                      >
                        {matching ? <><Loader2 className="w-5 h-5 animate-spin" /> Finding opponent…</> : <><Zap className="w-5 h-5" /> Auto Match Me ⚔️</>}
                      </motion.button>
                      <p className="text-slate-600 text-xs mt-3">Prefers students from your branch</p>
                    </div>
                  </motion.div>
                )}

                {/* FIND PLAYER */}
                {mode === "find" && (
                  <motion.div key="find" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="space-y-3">
                    <p className="text-slate-400 text-sm">Search any student — system picks a random test, you play first</p>
                    <div ref={searchRef} className="relative">
                      <div className="relative">
                        <input
                          ref={inputRef}
                          value={searchQuery}
                          onChange={e => { setSearchQuery(e.target.value); searchUsers(e.target.value); }}
                          onKeyDown={e => e.key === "Escape" && setSearchResults([])}
                          placeholder="Search by name or email…"
                          className="input-dark w-full rounded-xl text-sm pr-9"
                          autoComplete="off"
                        />
                        {searching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-slate-500" />}
                      </div>

                      {/* Portal dropdown — escapes all stacking contexts */}
                      {searchResults.length > 0 && typeof window !== "undefined" && inputRef.current && createPortal(
                        <div
                          style={{
                            position: "fixed",
                            top: inputRef.current.getBoundingClientRect().bottom + 6,
                            left: inputRef.current.getBoundingClientRect().left,
                            width: inputRef.current.getBoundingClientRect().width,
                            zIndex: 9999,
                            background: "rgba(8,14,28,0.98)",
                            backdropFilter: "blur(20px)",
                            borderRadius: 16,
                            border: "1px solid rgba(255,255,255,0.12)",
                            boxShadow: "0 16px 48px rgba(0,0,0,0.6)",
                            overflow: "hidden",
                          }}
                        >
                          {searchResults.map((u) => (
                            <div
                              key={u.uid}
                              onMouseDown={(e) => {
                                e.stopPropagation(); // prevents document mousedown from clearing results before this fires
                                challengeUser(u.uid, u.name);
                                setSearchResults([]);
                                setSearchQuery("");
                              }}
                              className="flex items-center gap-3 px-3 py-2.5 hover:bg-white/6 border-b border-white/6 last:border-0 cursor-pointer transition-colors group"
                            >
                              <KodamaAvatar iconId={u.iconId ?? 0} colorId={u.colorId ?? 0} size={32} name={u.name} />
                              <div className="flex-1 min-w-0">
                                <p className="text-white text-sm font-semibold truncate">{u.name}</p>
                                <p className="text-slate-500 text-xs">{u.branch || "—"}</p>
                              </div>
                              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                                style={{ background: "rgba(220,38,38,0.2)", color: "#FCA5A5" }}>
                                {challenging === u.uid ? "Sending…" : "⚔️ Challenge"}
                              </span>
                              {challenging === u.uid && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 flex-shrink-0" />}
                            </div>
                          ))}
                        </div>,
                        document.body
                      )}

                      {searchResults.length === 0 && searchQuery.length > 1 && !searching && (
                        <p className="text-slate-600 text-sm py-3 text-center">No students found for "{searchQuery}"</p>
                      )}
                    </div>
                  </motion.div>
                )}

              </AnimatePresence>
            </div>
          </motion.div>

          {/* Pending responses (needs MY action) */}
          <AnimatePresence>
            {pending.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border overflow-hidden" style={{ background: "rgba(245,158,11,0.06)", borderColor: "rgba(245,158,11,0.25)" }}>
                <div className="px-4 py-3 border-b flex items-center gap-2" style={{ borderColor: "rgba(245,158,11,0.15)" }}>
                  <span className="relative flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" /><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" /></span>
                  <p className="text-amber-300 font-bold text-sm">Action needed — {pending.length} challenge{pending.length > 1 ? "s" : ""} waiting for you</p>
                </div>
                <div className="p-3 space-y-2">
                  {pending.map(ch => {
                    const hoursLeft = Math.max(0, Math.floor((ch.expiresAt - Date.now()) / 3_600_000));
                    return (
                      <motion.div key={ch.id} layout className="rounded-2xl p-4 border" style={{ background: "rgba(255,255,255,0.03)", borderColor: "rgba(245,158,11,0.2)" }}>
                        <div className="flex items-center gap-3 mb-3">
                          <KodamaAvatar iconId={ch.challengerIconId ?? 0} colorId={ch.challengerColorId ?? 0} size={44} name={ch.challengerName} />
                          <div className="flex-1 min-w-0">
                            <p className="text-white font-bold text-sm">{ch.challengerName} challenged you!</p>
                            <p className="text-slate-400 text-xs truncate">{ch.testTitle}</p>
                            <span className="flex items-center gap-1 text-amber-400/70 text-[10px] mt-0.5"><Timer className="w-3 h-3" />{hoursLeft}h left to respond</span>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}
                            onClick={() => respond(ch.id, "accept")} disabled={responding === ch.id}
                            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-1.5"
                            style={{ background: "linear-gradient(135deg,#15803D,#065F46)" }}>
                            {responding === ch.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Accept & Play
                          </motion.button>
                          <button onClick={() => respond(ch.id, "decline")} disabled={responding === ch.id}
                            className="px-4 py-2.5 rounded-xl text-sm font-semibold transition-all"
                            style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", color: "#FCA5A5" }}>
                            Decline
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ══ RIGHT ══════════════════════════════════════════════════════ */}
        <div className="space-y-4">

          {/* Active challenges */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
            className="rounded-2xl border border-white/8 overflow-hidden"
            style={{ background: "linear-gradient(180deg,rgba(15,30,55,0.9),rgba(10,20,40,0.85))" }}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/8" style={{ background: "rgba(239,68,68,0.04)" }}>
              <div className="flex items-center gap-2 text-white font-bold text-sm"><Shield className="w-4 h-4 text-red-400" /> Active</div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-2 py-0.5 rounded-full font-bold" style={{ background: "rgba(239,68,68,0.18)", color: "#FCA5A5", border: "1px solid rgba(239,68,68,0.3)" }}>{active.length}</span>
                <button onClick={loadChallenges} className="text-slate-600 hover:text-slate-300 transition p-1"><RefreshCw className="w-3.5 h-3.5" /></button>
              </div>
            </div>
            <div className="p-3">
              {loading ? (
                <div className="space-y-2">{[1, 2].map(i => <div key={i} className="h-[72px] rounded-2xl shimmer" />)}</div>
              ) : active.length === 0 ? (
                <div className="text-center py-8"><Swords className="w-7 h-7 mx-auto mb-2 text-slate-800" /><p className="text-slate-600 text-sm">No active challenges</p></div>
              ) : (
                <div className="space-y-2">
                  {active.map(ch => {
                    const isMe = ch.challengerUid === uid;
                    const opp = isMe ? ch.challengedName : ch.challengerName;
                    const oppIconId = isMe ? ch.challengedIconId : ch.challengerIconId;
                    const oppColorId = isMe ? ch.challengedColorId : ch.challengerColorId;
                    const hoursLeft = Math.max(0, Math.floor((ch.expiresAt - Date.now()) / 3_600_000));
                    const iCanPlay = canIPlay(ch, uid!);
                    return (
                      <motion.div key={ch.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
                        className="rounded-2xl p-3.5 border"
                        style={{ background: "rgba(255,255,255,0.03)", borderColor: iCanPlay ? "rgba(59,130,246,0.35)" : "rgba(255,255,255,0.08)" }}>
                        <div className="flex items-center gap-2.5 mb-2">
                          <KodamaAvatar iconId={oppIconId ?? 0} colorId={oppColorId ?? 0} size={36} name={opp} />
                          <div className="flex-1 min-w-0">
                            <p className="text-white text-sm font-bold truncate">vs {opp}</p>
                            <p className="text-slate-500 text-xs truncate">{ch.testTitle}</p>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold flex-shrink-0"
                            style={iCanPlay ? { background: "rgba(59,130,246,0.15)", color: "#93C5FD" } : { background: "rgba(245,158,11,0.12)", color: "#FCD34D" }}>
                            {statusLabel(ch, uid!)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1 text-slate-600 text-xs"><Timer className="w-3 h-3" />{hoursLeft}h left</span>
                          {iCanPlay && (
                            <button onClick={() => router.push(`/test/${ch.testId}?challenge=${ch.id}`)}
                              className="text-xs font-bold px-3 py-1.5 rounded-xl" style={{ background: "linear-gradient(135deg,#1D4ED8,#0891B2)", color: "white" }}>
                              Take Test →
                            </button>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>

          {/* History */}
          {completed.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
              className="rounded-2xl border border-white/8 overflow-hidden"
              style={{ background: "linear-gradient(180deg,rgba(15,30,55,0.9),rgba(10,20,40,0.85))" }}>
              <div className="px-4 py-3 border-b border-white/8 flex items-center gap-2 text-white font-bold text-sm">
                <Trophy className="w-4 h-4 text-yellow-400" /> Battle History
              </div>
              <div className="p-3 space-y-2">
                {completed.slice(0, 8).map(ch => {
                  const isMe = ch.challengerUid === uid;
                  const opp = isMe ? ch.challengedName : ch.challengerName;
                  const myScore = isMe ? ch.challengerScore : ch.challengedScore;
                  const oppScore = isMe ? ch.challengedScore : ch.challengerScore;
                  const won = ch.winnerUid === uid;
                  const declined = ch.status === "declined";
                  const expired = ch.status === "expired";
                  return (
                    <div key={ch.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 border"
                      style={{ background: won ? "rgba(16,185,129,0.06)" : "rgba(239,68,68,0.06)", borderColor: won ? "rgba(16,185,129,0.15)" : "rgba(239,68,68,0.12)" }}>
                      <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: won ? "rgba(16,185,129,0.15)" : "rgba(239,68,68,0.15)" }}>
                        {won ? <Trophy className="w-4 h-4 text-emerald-400" /> : <XCircle className="w-4 h-4 text-red-400" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-xs font-semibold truncate">vs {opp}</p>
                        <p className="text-slate-600 text-[10px] truncate">{ch.testTitle}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        {declined ? (
                          <p className="text-xs font-bold text-amber-400">Declined</p>
                        ) : expired ? (
                          <p className="text-xs font-bold text-slate-500">Expired</p>
                        ) : (
                          <>
                            <p className={`text-xs font-bold ${won ? "text-emerald-400" : "text-red-400"}`}>{myScore ?? 0}% vs {oppScore ?? 0}%</p>
                            <p className={`text-[10px] ${won ? "text-emerald-600" : "text-red-600"}`}>{won ? "Won 🏆" : "Lost"}</p>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
