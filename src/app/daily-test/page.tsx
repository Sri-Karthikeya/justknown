

"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Calendar, Flame, Clock, CheckCircle, Lock, Target, ChevronRight } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { format, subDays } from "date-fns";
import type { Test } from "@/types";
import { getEffectivePlan, getPlanTier, getEffectiveStreak } from "@/types";
import PlusRouteRedirect from "@/components/PlusRouteRedirect";

export default function DailyTestPage() {
  return <PlusRouteRedirect><DailyTestContent /></PlusRouteRedirect>;
}

function DailyTestContent() {
  const { userData, getIdToken } = useAuth();
  const [dailyTest, setDailyTest] = useState<Test | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeLeft, setTimeLeft] = useState("");
  const branch = userData?.profile?.branch;
  const effStreak = getEffectiveStreak(userData?.streak);
  const streak = effStreak.current;
  const bestStreak = effStreak.best;
  const today = format(new Date(), "yyyy-MM-dd");
  const todayCompleted = userData?.progress?.daily?.[today]?.completed;
  const todayScore = userData?.progress?.daily?.[today]?.score;

  // Last 7 days for streak heatmap
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = subDays(new Date(), 6 - i);
    const key = format(d, "yyyy-MM-dd");
    return { key, label: format(d, "EEE"), done: !!userData?.streak?.history?.[key] };
  });

  const planTier = userData?.plan
    ? getPlanTier(getEffectivePlan(userData.plan, userData.trial, userData.grants))
    : "basic";

  useEffect(() => {
    if (!branch) return;
    const load = async () => {
      const token = await getIdToken();
      const res = await fetch(`/api/tests/daily?branch=${branch}&plan=${planTier}`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      setDailyTest(data.test);
      setLoading(false);
    };
    load().catch(() => setLoading(false));
  }, [branch, planTier]);

  // Countdown
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const midnight = new Date(now); midnight.setHours(24, 0, 0, 0);
      const diff = midnight.getTime() - now.getTime();
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setTimeLeft(`${h}h ${m}m ${s}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <DashboardLayout>
      <div className="max-w-2xl mx-auto">
        <div className="mb-6">
          <h1 className="font-heading font-bold text-2xl text-white mb-1 flex items-center gap-2">
            <Calendar className="w-6 h-6 text-electric" /> Daily Test
          </h1>
          <p className="text-slate-500 text-sm">Complete once per day to build your streak · Resets at midnight</p>
        </div>

        {/* Streak card */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          className="glass rounded-2xl p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading font-semibold text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-400" /> Your Streak
            </h2>
            <span className="text-slate-500 text-xs font-mono">{timeLeft} remaining today</span>
          </div>
          <div className="flex items-end gap-6 mb-5">
            <div>
              <span className="streak-flame text-5xl">🔥</span>
            </div>
            <div>
              <div className="font-heading font-extrabold text-5xl text-white">{streak}</div>
              <div className="text-slate-500 text-sm">days in a row</div>
            </div>
            <div className="ml-auto text-right">
              <div className="font-heading font-bold text-2xl text-yellow-400">{bestStreak}</div>
              <div className="text-slate-500 text-xs">best streak</div>
            </div>
          </div>

          {/* 7-day heatmap */}
          <div className="grid grid-cols-7 gap-2">
            {last7.map(d => (
              <div key={d.key} className="flex flex-col items-center gap-1">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold transition-all ${
                  d.done
                    ? "bg-orange-500/80 text-white border border-orange-400"
                    : d.key === today
                    ? "bg-navy-700 border-2 border-dashed border-orange-600/50 text-orange-400"
                    : "bg-navy-800 text-slate-600"
                }`}>
                  {d.done ? "🔥" : d.key === today ? "?" : "·"}
                </div>
                <span className="text-slate-600 text-xs">{d.label}</span>
              </div>
            ))}
          </div>

          {streak >= 3 && (
            <p className="text-orange-400 text-xs mt-3 text-center">
              🏆 {streak >= 30 ? "Incredible!" : streak >= 14 ? "On fire!" : streak >= 7 ? "Great streak!" : "Keep it going!"} {streak} days strong!
            </p>
          )}
        </motion.div>

        {/* Today's test */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className={`glass rounded-2xl p-6 mb-6 border ${
            todayCompleted ? "border-green-700/40" : dailyTest ? "border-electric/30 glow-electric" : "border-navy-700"
          }`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading font-semibold text-white">Today's Test</h2>
            <span className="text-xs text-slate-500 font-mono">{format(new Date(), "d MMM yyyy")}</span>
          </div>

          {loading ? (
            <div className="h-20 shimmer rounded-xl" />
          ) : !dailyTest ? (
            <div className="text-center py-6">
              <Calendar className="w-10 h-10 text-slate-700 mx-auto mb-2" />
              <p className="text-slate-500 text-sm">No test scheduled for today</p>
              <p className="text-slate-600 text-xs mt-1">Check back tomorrow</p>
            </div>
          ) : todayCompleted ? (
            <div className="text-center py-4">
              <CheckCircle className="w-12 h-12 text-green-400 mx-auto mb-3" />
              <p className="text-green-400 font-semibold text-lg mb-1">Completed! 🎉</p>
              <p className="text-slate-400 text-sm mb-1">{dailyTest.title}</p>
              {todayScore !== undefined && (
                <div className="inline-flex items-center gap-2 bg-green-900/20 border border-green-700/30 rounded-xl px-4 py-2 mt-2">
                  <Target className="w-4 h-4 text-green-400" />
                  <span className="text-green-400 font-bold">{todayScore}% scored</span>
                </div>
              )}
              <p className="text-slate-600 text-xs mt-3">Come back tomorrow to keep your streak! 🔥</p>
            </div>
          ) : (
            <>
              <h3 className="font-heading font-bold text-xl text-white mb-2">{dailyTest.title}</h3>
              <div className="flex gap-4 text-sm text-slate-400 mb-5">
                <span className="flex items-center gap-1">
                  <Target className="w-4 h-4 text-electric" />{dailyTest.totalQuestions} questions
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-4 h-4 text-electric" />{dailyTest.durationMinutes} minutes
                </span>
              </div>
              <div className="bg-electric/5 border border-electric/15 rounded-xl px-4 py-3 text-xs text-slate-400 mb-5">
                <span className="text-electric font-semibold">💡 Tip:</span> Complete this test to preserve your {streak > 0 ? `${streak}-day ` : ""}streak!
              </div>
              <Link href={`/test/${dailyTest.id}`} className="btn-primary w-full py-3.5 text-center text-base font-semibold block">
                Start Daily Test →
              </Link>
            </>
          )}
        </motion.div>

        {/* Past completions */}
        {userData?.progress?.daily && Object.keys(userData.progress.daily).length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="glass rounded-2xl p-5">
            <h2 className="font-heading font-semibold text-white mb-4">Recent History</h2>
            <div className="space-y-2">
              {Object.entries(userData.progress.daily)
                .sort((a, b) => b[0].localeCompare(a[0]))
                .slice(0, 7)
                .map(([date, data]: [string, any]) => (
                  <div key={date} className="flex items-center justify-between px-4 py-2.5 bg-navy-800/50 rounded-xl">
                    <div className="flex items-center gap-3">
                      <span className={`text-base ${data.completed ? "🔥" : "❌"}`}>
                        {data.completed ? "🔥" : "❌"}
                      </span>
                      <span className="text-slate-400 text-sm">{format(new Date(date), "EEE, d MMM")}</span>
                    </div>
                    {data.completed && (
                      <span className="text-green-400 text-sm font-semibold">{data.score}%</span>
                    )}
                  </div>
                ))}
            </div>
          </motion.div>
        )}
      </div>
    </DashboardLayout>
  );
}
