"use client";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar, Flame, Lock, ChevronRight,
  Clock, BookOpen, Trophy, TrendingUp, BarChart3, Swords, Target, CheckCircle,
  Gift, Star, AlertTriangle, BookMarked, Sparkles,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import PlusDashboard from "@/app/dashboard/PlusDashboard";
import { useAuth } from "@/hooks/useAuth";
import { getPlatformConfig } from "@/lib/platform-config";
import { PLAN_LABELS, getPlanTier, getEffectiveStreak, type Test, type PlatformConfig, type PlanType } from "@/types";
import { format } from "date-fns";
import { loadTrialEligibility, startTrialFlow, withAuthIntent, type ClientEntitlement } from "@/lib/trial-client";
import toast from "react-hot-toast";

const TEST_TYPES: { value: string; label: string; color: string }[] = [
  { value: "all",           label: "All",           color: "text-slate-300 bg-navy-800 border-navy-700" },
  { value: "mock",          label: "Mock",          color: "text-blue-400 bg-blue-400/10 border-blue-400/30" },
  { value: "pyq",           label: "PYQs",          color: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30" },
  { value: "subject_wise",  label: "Subject-wise",  color: "text-purple-400 bg-purple-400/10 border-purple-400/30" },
  { value: "most_expected", label: "Most Expected", color: "text-pink-400 bg-pink-400/10 border-pink-400/30" },
  { value: "final_battle",  label: "Final Battle",  color: "text-red-400 bg-red-400/10 border-red-400/30" },
  { value: "war_mode",      label: "WAR MODE",      color: "text-orange-400 bg-orange-400/10 border-orange-400/30" },
];

const TYPE_COLORS: Record<string, string> = {
  mock:          "text-blue-400 bg-blue-400/10",
  pyq:           "text-yellow-400 bg-yellow-400/10",
  daily:         "text-green-400 bg-green-400/10",
  weekly:        "text-cyan-400 bg-cyan-400/10",
  subject_wise:  "text-purple-400 bg-purple-400/10",
  important:     "text-orange-400 bg-orange-400/10",
  most_expected: "text-pink-400 bg-pink-400/10",
  final_battle:  "text-red-400 bg-red-400/10",
  war_mode:      "text-red-400 bg-red-400/15",
};

export default function DashboardPage() {
  const { effectivePlan, platformConfig, loading } = useAuth();
  if (loading || !platformConfig) return <div className="min-h-screen bg-navy-950 bg-grid" />;
  if ((effectivePlan === "plus" || effectivePlan === "pro") && platformConfig.features.learning_paths === true) return <PlusDashboard />;
  return <LegacyDashboardPage />;
}

function LegacyDashboardPage() {
  const { user, userData, effectivePlan } = useAuth();
  const router = useRouter();
  const [config, setConfig]             = useState<PlatformConfig | null>(null);
  const [dailyTest, setDailyTest]       = useState<Test | null>(null);
  const [tests, setTests]               = useState<Test[]>([]);
  const [loadingTests, setLoadingTests] = useState(true);
  const [timeToMidnight, setTimeToMidnight] = useState("");
  const [myRank, setMyRank]             = useState<number | null>(null);
  const [typeFilter, setTypeFilter]     = useState("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [syllabusSummary, setSyllabusSummary] = useState<{
    mode: "proficiency" | "checklist";
    totalChapters: number;
    attemptedChapters?: number;
    avgProficiency?: number | null;
    markedCount?: number;
  } | null>(null);
  const [trialEntitlement, setTrialEntitlement] = useState<ClientEntitlement | null>(null);
  const [trialCountdown, setTrialCountdown] = useState("");
  const [trialBannerDismissed, setTrialBannerDismissed] = useState(false);

  const branch     = userData?.profile?.branch;
  const effStreak  = getEffectiveStreak(userData?.streak);
  const streak     = effStreak.current;
  const bestStreak = effStreak.best;
  const plan       = effectivePlan;
  const planTier   = getPlanTier(plan as PlanType);
  const isWarMode  = plan === "pro";
  const today      = format(new Date(), "EEEE, d MMMM");

  // Countdown to midnight
  useEffect(() => {
    const tick = () => {
      const now      = new Date();
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      const diff = midnight.getTime() - now.getTime();
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setTimeToMidnight(`${h}h ${m}m ${s}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    getPlatformConfig().then(setConfig);
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) { setTrialEntitlement(null); return; }
    setTrialBannerDismissed(localStorage.getItem(`jk_trial_banner_dismissed:${user.uid}`) === "true");
    user.getIdToken().then(loadTrialEligibility).then((value) => {
      if (active) setTrialEntitlement(value);
    }).catch(() => {});
    return () => { active = false; };
  }, [user?.uid]);

  useEffect(() => {
    const expiresAt = trialEntitlement?.trial.active ? trialEntitlement.trial.expiresAt : null;
    if (!expiresAt || !user) return;
    const tick = () => {
      const remaining = expiresAt - Date.now();
      if (remaining > 0) {
        const days = Math.floor(remaining / 86_400_000);
        const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
        const minutes = Math.floor((remaining % 3_600_000) / 60_000);
        setTrialCountdown(days > 0 ? `${days}d ${hours}h left` : `${hours}h ${minutes}m left`);
        return;
      }
      setTrialCountdown("0m left");
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [trialEntitlement?.trial.active, trialEntitlement?.trial.expiresAt, user?.uid]);

  const handleTrialStart = async () => {
    if (!user || !trialEntitlement) return;
    if (trialEntitlement.trialEligibility === "needs_email_verification") {
      router.push(withAuthIntent("/verify-email", "plus_trial", "/dashboard"));
      return;
    }
    try {
      const token = await user.getIdToken();
      let result = await startTrialFlow(token);
      if (result.outcome === "needs_verification") {
        router.push(withAuthIntent("/verify-email", "plus_trial", "/dashboard"));
        return;
      }
      if (result.outcome === "confirm") {
        if (!window.confirm(`Start your ${result.entitlement.trialHours}-hour Plus trial? No payment is needed.`)) return;
        result = await startTrialFlow(token, { autoStart: true });
      }
      if (result.outcome === "started") toast.success("Your Plus trial has started.");
      else if (result.outcome === "active") toast.success("Your Plus trial is active.");
      else if (result.outcome === "used") toast("You have already used your free trial.");
      else if (result.outcome === "error") toast.error(result.message);
      setTrialEntitlement(await loadTrialEligibility(token));
    } catch {
      toast.error("Unable to start your trial right now.");
    }
  };

  // Fetch tests — always fresh, no caching
  useEffect(() => {
    if (!branch || !user) return;
    setLoadingTests(true);

    user.getIdToken(/* forceRefresh */ true).then(token => {
      const headers = {
        Authorization: `Bearer ${token}`,
        "Cache-Control": "no-cache",
      };

      // Tests (large limit so we can group by subject client-side)
      fetch(`/api/tests?branch=${branch}&plan=${plan}&limit=200`, {
        headers,
        cache: "no-store",
      })
        .then(r => r.json())
        .then(data => { setTests(data.tests || []); setLoadingTests(false); })
        .catch(() => setLoadingTests(false));

      // Daily test
      fetch(`/api/tests/daily?branch=${branch}&plan=${planTier}`, { headers, cache: "no-store" })
        .then(r => r.json())
        .then(data => setDailyTest(data.test || null))
        .catch(() => {});

      // Global rank
      fetch(`/api/leaderboard?tab=allTime`, { headers, cache: "no-store" })
        .then(r => r.json())
        .then(data => { if (data.myRank?.rank) setMyRank(data.myRank.rank); })
        .catch(() => {});

      // Syllabus teaser (proficiency for Plus/Pro, checklist count for Free/Basic)
      fetch(`/api/syllabus/summary?branch=${branch}`, { headers, cache: "no-store" })
        .then(r => r.json())
        .then(data => { if (!data.error) setSyllabusSummary(data); })
        .catch(() => {});
    });
  }, [branch, plan, user]);

  // Unique subjects from fetched tests
  const subjectsList = useMemo(() => {
    const map = new Map<string, string>(); // subjectId -> subjectName
    for (const t of tests) {
      const sid = t.subjectId != null ? String(t.subjectId) : null;
      const sname = (t as any).subjectName as string | null;
      if (sid && sname) map.set(sid, sname);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tests]);

  // Apply filters then group by subject
  const filteredTests = useMemo(() => {
    return tests.filter(t => {
      if (typeFilter !== "all" && t.testType !== typeFilter) return false;
      if (subjectFilter !== "all") {
        const sid = t.subjectId != null ? String(t.subjectId) : null;
        if (sid !== subjectFilter) return false;
      }
      return true;
    });
  }, [tests, typeFilter, subjectFilter]);

  // Group filtered tests by subjectId → show 5 per group
  const testsBySubject = useMemo(() => {
    const map: Map<string, { subjectName: string; tests: Test[] }> = new Map();

    for (const t of filteredTests) {
      const sid   = t.subjectId != null ? String(t.subjectId) : "__other__";
      const sname = (t as any).subjectName as string | null | undefined;
      const label = sname || "General";

      if (!map.has(sid)) map.set(sid, { subjectName: label, tests: [] });
      map.get(sid)!.tests.push(t);
    }

    // Sort entries alphabetically by subject name, __other__ last
    return Array.from(map.entries())
      .sort(([aKey, aVal], [bKey, bVal]) => {
        if (aKey === "__other__") return 1;
        if (bKey === "__other__") return -1;
        return aVal.subjectName.localeCompare(bVal.subjectName);
      });
  }, [filteredTests]);

  // Stats
  const avgScore = useMemo(() => {
    const completed = Object.values(userData?.progress?.tests || {})
      .filter((t: any) => t.status === "completed" && typeof t.score === "number");
    if (completed.length === 0) return null;
    return Math.round(
      completed.reduce((sum: number, t: any) => sum + t.score, 0) / completed.length
    );
  }, [userData?.progress?.tests]);

  const testsDoneCount = useMemo(
    () => Object.values(userData?.progress?.tests || {}).filter((t: any) => t.status === "completed").length,
    [userData?.progress?.tests]
  );

  return (
    <DashboardLayout>

      {/* Referral reward pending — friend used your code, but the reward plan isn't enabled yet */}
      {userData?.referral?.status === "pending" && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="referral-pending-banner flex items-center gap-2 mb-4 px-3 py-2 rounded-lg"
        >
          <Gift className="referral-pending-icon w-3.5 h-3.5 flex-shrink-0" />
          <p className="referral-pending-copy text-xs leading-snug">
            Your friend used your referral! You'll get Plus as soon as it's available — currently Plus is unavailable.
          </p>
        </motion.div>
      )}

      {/* WAR MODE Banner */}
      {isWarMode && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="war-mode-pulse bg-gradient-to-r from-red-950 to-orange-950 border border-red-700/40 rounded-2xl p-5 mb-6"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-heading font-extrabold text-2xl text-gradient-fire mb-1">
                ⚔️ WAR MODE ACTIVE
              </h2>
              <p className="text-red-300 text-sm">30-day final assault. No excuses. Every test counts.</p>
            </div>
            <Link href="/war-mode" className="btn-war text-sm px-4 py-2">Enter →</Link>
          </div>
        </motion.div>
      )}

      {trialEntitlement?.trial.active && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-2xl p-4 mb-5 border border-electric/30 bg-electric/5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-white">Plus trial: {trialCountdown}</p>
            <p className="text-slate-400 text-xs mt-1">Your Plus access and progress continue during the trial.</p>
          </div>
          <Link href="/pricing" className="btn-ghost px-4 py-2 text-sm">Get Plus</Link>
        </motion.div>
      )}

      {!trialEntitlement?.trial.active && !trialBannerDismissed && config?.trial?.enabled === true &&
        (trialEntitlement?.trialEligibility === "eligible" || trialEntitlement?.trialEligibility === "needs_email_verification") && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-2xl p-4 mb-5 border border-violet-500/25 bg-purple-400/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-white">{trialEntitlement.trialEligibility === "eligible" ? "Try Plus free for 2 days" : "Verify your email to unlock your free Plus trial"}</p>
              <p className="text-slate-400 text-xs mt-1">No payment is needed to start the trial.</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={handleTrialStart} className="btn-primary px-4 py-2 text-sm">
                {trialEntitlement.trialEligibility === "eligible" ? "Start free trial" : "Verify email"}
              </button>
              <button
                aria-label="Dismiss trial offer"
                onClick={() => {
                  setTrialBannerDismissed(true);
                  if (user) localStorage.setItem(`jk_trial_banner_dismissed:${user.uid}`, "true");
                }}
                className="text-slate-500 hover:text-white px-2 py-1"
              >×</button>
            </div>
          </motion.div>
        )}

      {/* Greeting + Syllabus, side by side */}
      <div className="mb-6 flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-heading font-bold text-2xl text-white mb-1 flex items-center gap-2 flex-wrap">
            Hey {userData?.profile?.name?.split(" ")[0] || "Student"} 👋
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold align-middle bg-white/5 border border-white/10 text-slate-300">
              <Star className="w-3 h-3 text-amber-400" />
              {PLAN_LABELS[effectivePlan as keyof typeof PLAN_LABELS] || "Free"}
            </span>
          </h1>
          <p className="text-slate-500 text-sm">{today} · {branch || "Select your branch"}</p>
        </div>

        <Link href="/syllabus" className="flex-shrink-0 lg:mr-20 xl:mr-28">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass rounded-xl pl-2.5 pr-3 py-2 border border-navy-700 hover:border-electric/30 transition-colors flex items-center gap-2"
          >
            <div className="w-8 h-8 rounded-lg bg-electric/10 border border-electric/25 flex items-center justify-center flex-shrink-0">
              <BookMarked className="w-4 h-4 text-electric" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="font-heading font-bold text-white text-xs leading-tight">Syllabus</p>
                {syllabusSummary?.mode === "proficiency" && (
                  <Sparkles className="w-2.5 h-2.5 text-violet-300 flex-shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-slate-500 leading-tight truncate max-w-[140px]">
                {syllabusSummary?.mode === "proficiency"
                  ? (syllabusSummary.avgProficiency !== null && syllabusSummary.avgProficiency !== undefined
                      ? `${syllabusSummary.avgProficiency}% avg proficiency`
                      : "Track your proficiency")
                  : syllabusSummary?.mode === "checklist"
                    ? `${syllabusSummary.markedCount || 0}/${syllabusSummary.totalChapters} done`
                    : "Chapter-wise prep"}
              </p>
            </div>

            <ChevronRight className="w-3.5 h-3.5 text-slate-600 flex-shrink-0" />
          </motion.div>
        </Link>
      </div>

      {/* Top Row: Daily Test + Streak */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">

        {config?.features.daily_tests !== false && (
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className={`glass rounded-2xl p-5 border ${
              dailyTest && !userData?.progress?.daily?.[format(new Date(), "yyyy-MM-dd")]?.completed
                ? "border-electric/30 glow-electric"
                : "border-navy-700"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-electric">
                <Calendar className="w-5 h-5" />
                <span className="font-semibold text-sm">Today's Test</span>
              </div>
              <span className="text-xs text-slate-500 font-mono">{timeToMidnight} left</span>
            </div>

            {dailyTest ? (
              <>
                <h3 className="font-heading font-bold text-white text-lg mb-1">{dailyTest.title}</h3>
                <div className="flex gap-3 text-xs text-slate-500 mb-4">
                  <span className="flex items-center gap-1"><BookOpen className="w-3 h-3" />{dailyTest.totalQuestions}Q</span>
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{dailyTest.durationMinutes}m</span>
                </div>
                {userData?.progress?.daily?.[format(new Date(), "yyyy-MM-dd")]?.completed ? (
                  <div className="flex items-center gap-2 text-green-400 text-sm font-semibold">
                    <span>✓ Completed!</span>
                    <span className="text-slate-500 font-normal">
                      Score: {userData.progress.daily[format(new Date(), "yyyy-MM-dd")].score}%
                    </span>
                  </div>
                ) : (
                  <Link href={`/test/${dailyTest.id}`} className="btn-primary py-2.5 px-5 text-sm inline-block w-full text-center">
                    Start Daily Test →
                  </Link>
                )}
              </>
            ) : (
              <div className="text-slate-500 text-sm py-2">No test scheduled for today</div>
            )}
          </motion.div>
        )}

        {config?.features.streak_tracking !== false && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="glass rounded-2xl p-5"
          >
            <div className="flex items-center gap-2 text-orange-400 mb-3">
              <Flame className="w-5 h-5" />
              <span className="font-semibold text-sm">Daily Streak</span>
            </div>
            <div className="flex items-end gap-4 mb-4">
              <span className="text-5xl">🔥</span>
              <div>
                <div className="font-heading font-extrabold text-4xl text-white">{streak}</div>
                <div className="text-slate-500 text-xs">days in a row</div>
              </div>
              <div className="ml-auto text-right">
                <div className="font-heading font-bold text-xl text-yellow-400">{bestStreak}</div>
                <div className="text-slate-500 text-xs">best streak</div>
              </div>
            </div>
            {effStreak.status === "done-today" ? (
              <p className="text-green-400 text-sm">✅ Nice! Today's streak is locked in.</p>
            ) : effStreak.status === "at-risk" ? (
              <p className="text-amber-400 text-sm flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Complete today's test or your {streak}-day streak ends tonight!
              </p>
            ) : effStreak.status === "expired" ? (
              <p className="text-slate-500 text-sm">Your streak reset — complete today's test to start a new one!</p>
            ) : (
              <p className="text-slate-500 text-sm">Complete a daily test to start your streak!</p>
            )}
          </motion.div>
        )}
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        {[
          { label: "Tests Done",  value: testsDoneCount,                     icon: Target,    color: "text-electric" },
          { label: "Avg Score",   value: avgScore !== null ? `${avgScore}%` : "—%", icon: TrendingUp, color: "text-green-400" },
          { label: "Global Rank", value: myRank ? `#${myRank}` : "#—",       icon: Trophy,    color: "text-yellow-400" },
        ].map((s) => (
          <div key={s.label} className="glass rounded-xl p-3 text-center">
            <s.icon className={`w-5 h-5 ${s.color} mx-auto mb-1`} />
            <div className="font-heading font-bold text-xl text-white">{s.value}</div>
            <div className="text-slate-500 text-xs">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Tests Section ── */}
      <div className="mb-6">

        {/* Section header with ONE See All */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-heading font-bold text-xl text-white">{branch} Tests</h2>
          <Link
            href="/tests"
            className="text-electric text-sm flex items-center gap-1 hover:gap-2 transition-all"
          >
            See all <ChevronRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Type filter pills */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-3 no-scrollbar">
          {TEST_TYPES.map(t => (
            <button
              key={t.value}
              onClick={() => setTypeFilter(t.value)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-all duration-150 ${
                typeFilter === t.value
                  ? t.color + " opacity-100 scale-105"
                  : "text-slate-500 bg-navy-800/60 border-navy-700 hover:text-slate-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Small subject pills (only if multiple subjects exist) */}
        {subjectsList.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-2 mb-4 no-scrollbar">
            <button
              onClick={() => setSubjectFilter("all")}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                subjectFilter === "all"
                  ? "bg-electric text-white"
                  : "bg-navy-800 text-slate-400 hover:text-white border border-navy-700"
              }`}
            >
              All
            </button>
            {subjectsList.map(s => (
              <button
                key={s.id}
                onClick={() => setSubjectFilter(s.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  subjectFilter === s.id
                    ? "bg-electric text-white"
                    : "bg-navy-800 text-slate-400 hover:text-white border border-navy-700"
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        )}

        {/* Subject cards */}
        {loadingTests ? (
          <div className="flex flex-col gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="glass rounded-2xl p-4 h-52 shimmer" />
            ))}
          </div>
        ) : testsBySubject.length === 0 ? (
          <div className="text-center py-16 glass rounded-2xl">
            <BookOpen className="w-10 h-10 text-slate-700 mx-auto mb-3" />
            <p className="text-slate-500 text-sm">No tests match your filters</p>
          </div>
        ) : (
          <AnimatePresence>
            <div className="flex flex-col gap-4">
              {testsBySubject.map(([subjectId, { subjectName, tests: subjectTests }], groupIdx) => (
                <motion.div
                  key={subjectId}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: groupIdx * 0.04 }}
                  className="glass rounded-2xl p-4 border border-navy-700"
                >
                  {/* Card header — subject name only, no See All */}
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-semibold text-white text-base">{subjectName}</h4>
                    <span className="text-xs text-slate-500">{subjectTests.length} tests</span>
                  </div>

                  {/* 5 test rows */}
                  <div className="flex flex-col gap-2">
                    {subjectTests.slice(0, 5).map((testItem, i) => (
                      <motion.div
                        key={testItem.id}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.03 }}
                      >
                        {testItem.isLocked ? (
                          <div
                            className="flex items-center gap-3 rounded-xl px-3 py-2.5 opacity-60 cursor-pointer hover:opacity-80 transition-opacity border border-navy-600 bg-navy-800/40"
                            onClick={() => router.push("/pricing")}
                          >
                            <div className="w-8 h-8 flex items-center justify-center rounded-lg bg-navy-700 shrink-0">
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-white truncate">{testItem.title}</div>
                              <div className="text-xs text-slate-500">
                                {testItem.totalQuestions}Q · {testItem.durationMinutes}m
                              </div>
                            </div>
                            <span className="text-xs text-slate-500 shrink-0">
                              {PLAN_LABELS[testItem.requiredPlan as keyof typeof PLAN_LABELS] || "Locked"}
                            </span>
                          </div>
                        ) : (
                          <Link href={`/test/${testItem.id}`}>
                            <div className={`flex items-center gap-3 rounded-xl px-3 py-2.5 border transition-all duration-150 cursor-pointer group ${
                              testItem.userStatus === "completed"
                                /* Gold gradient for completed tests */
                                ? "bg-gradient-to-r from-[#3a2800] via-[#5a3f00] to-[#3a2800] border-[#c69212]/50 shadow-[0_0_12px_rgba(196,146,18,0.2)]"
                                : testItem.userStatus === "in_progress"
                                ? "bg-navy-800/60 border-electric/20 hover:border-electric/40"
                                : "bg-navy-800/40 border-navy-600 hover:border-navy-500 hover:bg-navy-800/70"
                            }`}>
                              <div className={`w-8 h-8 flex items-center justify-center rounded-lg shrink-0 ${
                                testItem.userStatus === "completed"
                                  ? "bg-gradient-to-br from-[#b57f00] to-[#f4c54a]"
                                  : "bg-navy-700"
                              }`}>
                                {testItem.userStatus === "completed"
                                  ? <CheckCircle className="w-4 h-4 text-[#3a2800]" />
                                  : <BookOpen className="w-3.5 h-3.5 text-electric" />
                                }
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className={`text-sm font-medium truncate ${
                                  testItem.userStatus === "completed" ? "text-[#f4c54a]" : "text-white"
                                }`}>
                                  {testItem.title}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                                  <span>{testItem.totalQuestions}Q</span>
                                  <span>·</span>
                                  <span>{testItem.durationMinutes}m</span>
                                  {testItem.userStatus === "completed" && testItem.userScore !== undefined && (
                                    <>
                                      <span>·</span>
                                      <span className="text-[#f4c54a] font-semibold">{testItem.userScore}%</span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md capitalize ${
                                  TYPE_COLORS[testItem.testType] || "text-slate-400 bg-slate-400/10"
                                }`}>
                                  {testItem.testType.replace("_", " ")}
                                </span>
                                <ChevronRight className={`w-4 h-4 group-hover:translate-x-0.5 transition-transform ${
                                  testItem.userStatus === "completed" ? "text-[#c69212]" : "text-slate-600"
                                }`} />
                              </div>
                            </div>
                          </Link>
                        )}
                      </motion.div>
                    ))}
                  </div>

                  {/* "More tests" hint if >5 */}
                  {subjectTests.length > 5 && (
                    <Link
                      href={`/tests?subject=${subjectId}`}
                      className="flex items-center gap-1 mt-2 text-xs text-electric hover:text-blue-300 transition-colors"
                    >
                      +{subjectTests.length - 5} more in {subjectName} <ChevronRight className="w-3 h-3" />
                    </Link>
                  )}
                </motion.div>
              ))}
            </div>
          </AnimatePresence>
        )}
      </div>

      {/* Feature Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {config?.features.leaderboard !== false && (
          <Link href="/leaderboard" className="glass rounded-xl p-4 hover:border-electric/20 transition-colors">
            <Trophy className="w-6 h-6 text-yellow-400 mb-2" />
            <div className="font-semibold text-white text-sm">Leaderboard</div>
            <div className="text-slate-500 text-xs">See your rank</div>
          </Link>
        )}
        {config?.features.challenge_mode !== false && (
          <Link href="/challenge" className="glass rounded-xl p-4 hover:border-electric/20 transition-colors">
            <Swords className="w-6 h-6 text-cyan-400 mb-2" />
            <div className="font-semibold text-white text-sm">Challenge</div>
            <div className="text-slate-500 text-xs">Battle friends</div>
          </Link>
        )}
        {config?.features.materials !== false && (
          <Link href="/materials" className="glass rounded-xl p-4 hover:border-electric/20 transition-colors">
            <BookOpen className="w-6 h-6 text-purple-400 mb-2" />
            <div className="font-semibold text-white text-sm">Materials</div>
            <div className="text-slate-500 text-xs">Notes & PDFs</div>
          </Link>
        )}
        {config?.features.performance_analytics !== false && (
          <Link href="/profile" className="glass rounded-xl p-4 hover:border-electric/20 transition-colors">
            <BarChart3 className="w-6 h-6 text-green-400 mb-2" />
            <div className="font-semibold text-white text-sm">Analytics</div>
            <div className="text-slate-500 text-xs">Your progress</div>
          </Link>
        )}
      </div>

    </DashboardLayout>
  );
}
