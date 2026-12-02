"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Flame, Target, Clock, Zap, Trophy, BookOpen, AlertTriangle,
  CheckCircle, Circle, TrendingDown, ChevronRight, Shield
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { canAccessPlan, getEffectiveStreak } from "@/types";
import { format, differenceInDays } from "date-fns";
import { ref, onValue, set } from "firebase/database";
import { db } from "@/lib/firebase";
import toast from "react-hot-toast";

const ECET_DATE = new Date("2027-04-01"); // Approx exam date

const DAILY_MISSIONS = [
  { id: 1, label: "Complete Daily Test", points: 10, icon: Target },
  { id: 2, label: "Solve 20 Most-Expected Qs", points: 15, icon: Zap },
  { id: 3, label: "Review 1 Weak Subject", points: 20, icon: TrendingDown },
  { id: 4, label: "Take 1 Final Battle Mock", points: 25, icon: Shield },
  { id: 5, label: "Revise Formula Sheet", points: 10, icon: BookOpen },
];

export default function WarModePage() {
  const { user, userData, effectivePlan, getIdToken } = useAuth();
  const [completedMissions, setCompletedMissions] = useState<number[]>([]);
  const [daysLeft, setDaysLeft] = useState(0);
  const [weakSubjects, setWeakSubjects] = useState<any[]>([]);

  const hasAccess = effectivePlan === "pro";

  // Stable for the lifetime of this mount — a date rollover mid-session will
  // just pick up the new day next time the page loads, same as before.
  const today = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);

  useEffect(() => {
    setDaysLeft(Math.max(0, differenceInDays(ECET_DATE, new Date())));
  }, []);

  // Daily missions — synced through Firebase instead of localStorage, so
  // progress follows the student across devices (phone during a commute,
  // laptop at home) instead of being stuck to whichever browser they checked
  // a box in. onValue also means two open tabs/devices stay in sync live.
  useEffect(() => {
    if (!user) return;
    const missionsRef = ref(db, `2027users/${user.uid}/warMissions/${today}`);
    const unsubscribe = onValue(missionsRef, (snap) => {
      const val = snap.exists() ? (snap.val() as Record<string, boolean>) : {};
      setCompletedMissions(Object.keys(val).filter((k) => val[k]).map(Number));
    });
    return () => unsubscribe();
  }, [user, today]);

  // Weak subjects — was sending a token that's never actually set anywhere
  // in the app (`localStorage.getItem("token")` was always empty), so this
  // call silently failed auth every time. Now uses the same Firebase ID
  // token every other page uses.
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const token = await getIdToken();
        const res = await fetch("/api/ai/weak-subjects", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const d = await res.json();
        setWeakSubjects(d.subjects || []);
      } catch {
        // Non-critical widget — fail quietly, page still works without it.
      }
    })();
  }, [user, getIdToken]);

  const toggleMission = async (id: number) => {
    if (!user) return;
    const isDone = completedMissions.includes(id);
    // Optimistic UI update — the onValue listener above will reconcile with
    // the server's value a moment later regardless.
    setCompletedMissions(prev => isDone ? prev.filter(m => m !== id) : [...prev, id]);
    try {
      await set(ref(db, `2027users/${user.uid}/warMissions/${today}/${id}`), !isDone);
    } catch {
      // Roll back the optimistic update and let the student know it didn't save.
      setCompletedMissions(prev => isDone ? [...prev, id] : prev.filter(m => m !== id));
      toast.error("Couldn't save — check your connection and try again");
    }
  };

  const totalPoints = DAILY_MISSIONS.reduce((acc, m) => completedMissions.includes(m.id) ? acc + m.points : acc, 0);
  const maxPoints = DAILY_MISSIONS.reduce((acc, m) => acc + m.points, 0);

  if (!hasAccess) {
    return (
      <DashboardLayout>
        <div className="max-w-xl mx-auto text-center py-20">
          <div className="text-6xl mb-6">⚔️</div>
          <h2 className="font-heading font-extrabold text-3xl text-white mb-4">WAR MODE</h2>
          <p className="text-slate-400 mb-6">
            The ultimate final assault. Reserved for Pro students.
          </p>
          <div className="glass rounded-2xl p-6 mb-6 text-left space-y-3 text-sm text-slate-300">
            {["Daily missions with XP system", "Red-alert timer to exam day", "Weak subject battle list", "Final battle mock series (10 per branch)", "'What to study NOW' AI engine", "Mistake tracker heatmap"].map(f => (
              <div key={f} className="flex items-center gap-2"><CheckCircle className="w-4 h-4 text-red-400 flex-shrink-0" />{f}</div>
            ))}
          </div>
          <Link href="/pricing" className="btn-war px-8 py-4 inline-block text-base font-bold">
            Unlock WAR MODE — ₹129 →
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      {/* WAR MODE Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="war-mode-pulse bg-gradient-to-r from-red-950 via-red-950 to-orange-950 border border-red-600/40 rounded-3xl p-8 mb-6 relative overflow-hidden"
      >
        <div className="absolute inset-0 bg-gradient-radial from-red-600/10 via-transparent to-transparent pointer-events-none" />
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-500 via-orange-400 to-red-500" />

        <div className="flex items-start justify-between">
          <div>
            <h1 className="font-heading font-extrabold text-4xl text-gradient-fire mb-2 flex items-center gap-3">
              ⚔️ WAR MODE
            </h1>
            <p className="text-red-300 mb-6">Every hour counts. No mercy. ECET 2027 is coming.</p>

            {/* Countdown */}
            <div className="flex items-center gap-3">
              <div className="bg-red-900/60 border border-red-700 rounded-2xl px-6 py-4 text-center">
                <div className="font-heading font-extrabold text-5xl text-red-400">{daysLeft}</div>
                <div className="text-red-300 text-sm">days to ECET</div>
              </div>
              <div className="text-slate-400 text-sm max-w-xs">
                <p>📅 Exam date: April 2027</p>
                <p className="mt-1">📊 You need to study <span className="text-white font-bold">{Math.ceil(200 / Math.max(daysLeft, 1))} topics/day</span></p>
                <p className="mt-1">⏱️ At 3hrs/day = <span className="text-orange-400 font-bold">{daysLeft * 3}hrs total left</span></p>
              </div>
            </div>
          </div>

          <div className="hidden sm:block text-right">
            <div className="text-slate-400 text-sm mb-1">Today's XP</div>
            <div className="font-heading font-extrabold text-3xl text-orange-400">{totalPoints}/{maxPoints}</div>
            <div className="w-32 h-2 bg-red-900/60 rounded-full mt-2 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-red-500 to-orange-400 rounded-full transition-all"
                style={{ width: `${(totalPoints / maxPoints) * 100}%` }} />
            </div>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Daily Missions */}
        <div className="lg:col-span-2 space-y-4">
          <div className="glass rounded-2xl p-6">
            <h2 className="font-heading font-semibold text-white text-lg mb-1 flex items-center gap-2">
              <Target className="w-5 h-5 text-red-400" /> Today's Missions
            </h2>
            <p className="text-slate-500 text-sm mb-4">{format(new Date(), "EEEE, d MMMM")} · Resets at midnight</p>

            <div className="space-y-3">
              {DAILY_MISSIONS.map((m, i) => {
                const done = completedMissions.includes(m.id);
                return (
                  <motion.button
                    key={m.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.08 }}
                    onClick={() => toggleMission(m.id)}
                    className={`w-full flex items-center gap-4 p-4 rounded-xl border transition-all text-left ${
                      done ? "bg-green-900/20 border-green-700/40" : "bg-navy-800/50 border-navy-700 hover:border-red-700/40"
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      done ? "bg-green-600" : "bg-navy-700"
                    }`}>
                      {done ? <CheckCircle className="w-5 h-5 text-white" /> : <Circle className="w-5 h-5 text-slate-500" />}
                    </div>
                    <div className="flex-1">
                      <p className={`font-medium text-sm ${done ? "text-green-400 line-through opacity-70" : "text-white"}`}>
                        {m.label}
                      </p>
                    </div>
                    <span className={`text-xs font-bold ${done ? "text-green-400" : "text-orange-400"}`}>+{m.points} XP</span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Final Battle Mocks */}
          <div className="glass rounded-2xl p-6">
            <h2 className="font-heading font-semibold text-white mb-4 flex items-center gap-2">
              <Shield className="w-5 h-5 text-red-400" /> Final Battle Mocks
            </h2>
            <p className="text-slate-400 text-sm mb-4">High-intensity simulations. 120 questions. Real exam pattern.</p>
            <Link href="/tests?type=final_battle" className="flex items-center justify-between bg-red-950/60 border border-red-700/30 rounded-xl p-4 hover:border-red-600/50 transition-colors group">
              <div>
                <p className="text-white font-semibold">View All Final Battle Tests</p>
                <p className="text-slate-400 text-xs">Sorted by difficulty</p>
              </div>
              <ChevronRight className="w-5 h-5 text-red-400 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        </div>

        {/* Right sidebar */}
        <div className="space-y-4">
          {/* Weak Subjects */}
          <div className="glass rounded-2xl p-5">
            <h3 className="font-heading font-semibold text-white mb-1 flex items-center gap-2">
              <TrendingDown className="w-5 h-5 text-red-400" /> Attack Weaknesses
            </h3>
            <p className="text-slate-500 text-xs mb-4">AI-identified from your history</p>
            {weakSubjects.length === 0 ? (
              <p className="text-slate-500 text-sm">Take more tests to identify weak areas</p>
            ) : (
              <div className="space-y-2">
                {weakSubjects.slice(0, 5).map((s: any) => (
                  <div key={s.name} className="flex items-center gap-3">
                    <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
                    <div className="flex-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-white">{s.name}</span>
                        <span className="text-red-400 font-bold">{s.accuracy}%</span>
                      </div>
                      <div className="h-1.5 bg-navy-800 rounded-full mt-1 overflow-hidden">
                        <div className="h-full bg-red-500 rounded-full" style={{ width: `${s.accuracy}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* What to study NOW */}
          <div className="glass rounded-2xl p-5 border border-electric/20">
            <h3 className="font-heading font-semibold text-white mb-2 flex items-center gap-2">
              <BrandLogo className="w-5 h-5" /> Study NOW
            </h3>
            <p className="text-slate-400 text-xs mb-3">AI recommendation based on your weak areas + days left</p>
            <div className="space-y-2 text-sm">
              {[
                { priority: "🔴 HIGH", topic: "Shear Force & BM Diagrams", reason: "35% accuracy · High weightage" },
                { priority: "🟡 MED", topic: "Thermodynamics Laws", reason: "52% accuracy · 3-4 questions" },
                { priority: "🟢 LOW", topic: "Fluid Mechanics basics", reason: "71% accuracy · Maintain" },
              ].map(item => (
                <div key={item.topic} className="bg-navy-800/60 rounded-xl p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs">{item.priority}</span>
                    <span className="text-white font-medium text-sm">{item.topic}</span>
                  </div>
                  <p className="text-slate-500 text-xs">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Streak in WAR MODE */}
          {(() => {
            const effStreak = getEffectiveStreak(userData?.streak);
            return (
              <div className="glass rounded-2xl p-5 text-center">
                <div className="text-4xl mb-2 streak-flame">🔥</div>
                <div className="font-heading font-extrabold text-3xl text-orange-400">{effStreak.current}</div>
                <div className="text-slate-400 text-sm">day war streak</div>
                <div className="text-slate-600 text-xs mt-1">Best: {effStreak.best} days</div>
              </div>
            );
          })()}
        </div>
      </div>
    </DashboardLayout>
  );
}