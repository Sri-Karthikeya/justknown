"use client";
import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Zap, Trophy, Users, BookOpen, ChevronRight,
  Target, Clock, BarChart3, Shield, TrendingUp, Flame,
  CheckCircle, Lock, Star, Brain, Swords
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import LeaderboardPreview from "@/components/LeaderboardPreview";
import { useAuth } from "@/hooks/useAuth";
import { withAuthIntent } from "@/lib/trial-client";
import { useRouter } from "next/navigation";
import { BRANCHES, type Branch, type Test, type PlanType, type PlatformConfig } from "@/types";

type LandingPlanId = "basic" | "plus" | "pro";

const QUOTES = [
  { text: "The expert in anything was once a beginner.", author: "Helen Hayes" },
  { text: "Success is the sum of small efforts repeated day in and day out.", author: "Robert Collier" },
  { text: "Hard work beats talent when talent doesn't work hard.", author: "Tim Notke" },
  { text: "Don't wish it were easier. Wish you were better.", author: "Jim Rohn" },
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
  { text: "You don't have to be great to start, but you have to start to be great.", author: "Zig Ziglar" },
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "Believe you can and you're halfway there.", author: "Theodore Roosevelt" },
];

const LANDING_PLANS: {
  id: LandingPlanId;
  name: string;
  defaultPrice: number;
  duration: string;
  color: string;
  badge?: string;
  popular?: boolean;
  war?: boolean;
  tagline: string;
}[] = [
    {
      id: "basic",
      name: "Basic",
      defaultPrice: 0,
      duration: "1 Year",
      color: "from-slate-700 to-slate-600",
      badge: "Free for 1 Year",
      tagline: "For regular prep: tests, the daily test and your streak.",
    },
    {
      id: "plus",
      name: "Plus",
      defaultPrice: 149,
      duration: "Lifetime",
      color: "from-blue-700 to-blue-600",
      badge: "1 Referral or Pay",
      popular: true,
      tagline: "For daily study: guided learning paths, full tests and solutions.",
    },
    {
      id: "pro",
      name: "Pro",
      defaultPrice: 249,
      duration: "1 Year",
      color: "from-violet-700 to-blue-700",
      badge: "Best Value",
      war: true,
      tagline: "Everything in Plus, with advanced tools for top rankers.",
    },
  ];

const TYPE_COLORS: Record<string, string> = {
  mock: "text-blue-400 bg-blue-400/10",
  pyq: "text-yellow-400 bg-yellow-400/10",
  daily: "text-green-400 bg-green-400/10",
  weekly: "text-cyan-400 bg-cyan-400/10",
  subject_wise: "text-purple-400 bg-purple-400/10",
  important: "text-orange-400 bg-orange-400/10",
  most_expected: "text-pink-400 bg-pink-400/10",
  final_battle: "text-red-400 bg-red-400/10",
  war_mode: "text-red-400 bg-red-400/15",
};

function isPlanEnabled(config: PlatformConfig | null, planId: LandingPlanId): boolean {
  if (!config) return planId === "basic";
  return config.plans[planId] !== false;
}

function QuoteBlock() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(Math.floor(Math.random() * QUOTES.length));

    const timer = setInterval(() => {
      setIndex((value) => (value + 1) % QUOTES.length);
    }, 7000);

    return () => clearInterval(timer);
  }, []);

  const quote = QUOTES[index];

  return (
    <div className="relative mx-auto mt-4 max-w-md overflow-hidden rounded-xl border border-electric bg-navy-100 px-4 py-3.5 text-left shadow-[0_0_28px_rgba(59,130,246,0.07)] sm:mt-6 sm:max-w-xl sm:rounded-2xl sm:px-5 sm:py-5">
      <div className="absolute -top-2 left-3 font-heading text-5xl leading-none text-black select-none pointer-events-none sm:-top-3 sm:text-7xl">
        &quot;
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.45 }}
          className="relative z-10"
        >
          <p className="font-heading text-xs font-semibold leading-relaxed text-black sm:text-sm md:text-base">
            {quote.text}
          </p>
          <p className="mt-2 text-[11px] text-black-mini sm:mt-3 sm:text-xs">- {quote.author}</p>
        </motion.div>
      </AnimatePresence>
      <div className="relative z-10 mt-3 flex justify-center gap-1.5 sm:mt-4">
        {QUOTES.map((_, dotIndex) => (
          <button
            key={dotIndex}
            type="button"
            aria-label={`Show quote ${dotIndex + 1}`}
            onClick={() => setIndex(dotIndex)}
            className={`rounded-full transition-all duration-300 ${dotIndex === index
                ? "h-1.5 w-5 bg-electric"
                : "h-1.5 w-1.5 bg-white/15 hover:bg-white/30"
              }`}
          />
        ))}
      </div>
    </div>
  );
}

// function planPrice(config: PlatformConfig | null, plan: (typeof LANDING_PLANS)[0]): number {
//   if (plan.id === "free") return 0;
//   const fromFirebase = config?.pricing[plan.id];
//   return typeof fromFirebase === "number" ? fromFirebase : plan.defaultPrice;
// }

export default function HomePage() {
  const { user, loading, platformConfig } = useAuth();
  const router = useRouter();
  const [selectedBranch, setSelectedBranch] = useState<Branch>("CME");
  const [countedStats, setCountedStats] = useState(false);
  const [sampleTests, setSampleTests] = useState<Test[]>([]);
  const [questionCount, setQuestionCount] = useState(0);
  const [loadingSamples, setLoadingSamples] = useState(true);
  const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
  const statsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const loadQuestionCount = () => fetch("/api/stats", { cache: "no-store" })
      .then((res) => res.ok ? res.json() : null)
      .then((data) => { if (typeof data?.questions === "number") setQuestionCount(data.questions); })
      .catch(() => undefined);
    loadQuestionCount();
    const refresh = window.setInterval(loadQuestionCount, 60_000);
    return () => window.clearInterval(refresh);
  }, []);

  useEffect(() => {
    if (!loading && user) router.push("/dashboard");
  }, [user, loading, router]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingSamples(true);
    setExpandedSubject(null);
    // ↑ reset expanded when branch changes
    const params = new URLSearchParams({
      branch: selectedBranch,
      plan: "free",
      limit: "100",
      public: "1",
      t: String(Date.now()),
    });
    fetch(`/api/tests?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
    })
      .then(res => res.ok ? res.json() : { tests: [] })
      .then(data => setSampleTests(data.tests || []))
      .catch(() => { if (!controller.signal.aborted) setSampleTests([]); })
      .finally(() => { if (!controller.signal.aborted) setLoadingSamples(false); });
    return () => controller.abort();
  }, [selectedBranch]);

  // group by subjectId → subjectName
  const testsBySubject = useMemo(() => {
    const map = new Map<string, { subjectName: string; tests: Test[] }>();
    for (const t of sampleTests) {
      const sid = t.subjectId != null ? String(t.subjectId) : "__other__";
      const sname = (t as any).subjectName as string | null | undefined;
      const label = sname || "General";
      if (!map.has(sid)) map.set(sid, { subjectName: label, tests: [] });
      map.get(sid)!.tests.push(t);
    }
    return Array.from(map.entries()).sort(([aKey, aVal], [bKey, bVal]) => {
      if (aKey === "__other__") return 1;
      if (bKey === "__other__") return -1;
      return aVal.subjectName.localeCompare(bVal.subjectName);
    });
  }, [sampleTests]);

  // Animate stats on scroll
  useEffect(() => {
    if (loading || user) return; // stats section isn't mounted yet
    if (!statsRef.current) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setCountedStats(true); obs.disconnect(); } },
      { threshold: 0.4 }
    );
    obs.observe(statsRef.current);
    return () => obs.disconnect();
  }, [loading, user]);

  // While auth is resolving, or once we know the visitor is logged in and
  // about to be bounced to /dashboard, don't render the full public
  // marketing page — that's the "logged-out UI flashes, then jumps to the
  // dashboard" bug. Show a lightweight splash instead; it clears the instant
  // useAuth resolves (now a single fast DB read, see useAuth.tsx) or the
  // moment the redirect effect above fires.
  if (loading || user) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-electric/30 border-t-electric rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-navy-950 bg-grid">

      {/* ── HERO ─────────────────────────────────────────────────── */}
      <section className="pt-10 md:pt-14 pb-16 px-4 relative overflow-hidden">
        <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-electric/5 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute top-40 right-10 w-[300px] h-[300px] bg-cyan-500/5 rounded-full blur-[80px] pointer-events-none" />

        <div className="max-w-4xl mx-auto text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 bg-electric/10 border border-electric/20 rounded-full px-4 py-1.5 text-sm text-electric mb-6"
          >
            <span className="w-2 h-2 rounded-full bg-electric animate-pulse" />
            ECET 2027 Preparation Now Live
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="font-heading text-4xl sm:text-5xl lg:text-6xl font-extrabold mb-6 leading-tight"
          >
            Crack{" "}
            <span className="text-gradient-electric">ECET 2027</span>
            <br />
            Start Free Today
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-slate-400 text-base mb-10 max-w-2xl mx-auto leading-relaxed"
          >
            Branch-specific mock tests, PYQs, AI doubt solving, and daily challenges —
            built for AP diploma students by someone who gets it.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="flex flex-row md:flex-col gap-3 justify-center"
          >
            <Link
              href="/register"
              className="btn-primary text-sm px-3 py-3 inline-flex items-center justify-center gap-1"
            >
              Start Free <ChevronRight className="w-5 h-5" />
            </Link>

            <Link
              href="/login"
              className="btn-ghost text-base px-3 py-3 inline-flex items-center justify-center"
            >
              I have an account
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
          >
            <QuoteBlock />
          </motion.div>
        </div>
      </section>

      {/* ── STATS ────────────────────────────────────────────────── */}
      <section ref={statsRef} className="py-10 px-4">
        <div className="max-w-4xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Students", rawValue: 1200, suffix: "+", icon: Users },
            { label: "Tests Taken", rawValue: 1500, suffix: "+", icon: BookOpen },
            { label: "Questions", rawValue: questionCount, suffix: "+", icon: Target },
            { label: "Logins", rawValue: 100, suffix: "+", icon: TrendingUp },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={countedStats ? { opacity: 1, y: 0 } : {}}
              transition={{ delay: i * 0.1 }}
              className="glass rounded-2xl p-4 text-center"
            >
              <stat.icon className="w-6 h-6 text-electric mx-auto mb-2" />
              <div className="font-heading font-bold text-2xl text-white">
                {countedStats ? <><CountUp to={stat.rawValue} />{stat.suffix}</> : "0"}
              </div>
              <div className="text-slate-500 text-sm">{stat.label}</div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── SAMPLE TESTS ─────────────────────────────────────────── */}
      <section className="py-10 px-4">
        <div className="max-w-2xl mx-auto">

          {/* Section header */}
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-heading font-bold text-2xl text-white">
                {selectedBranch} Free Tests
              </h2>
              <p className="text-slate-500 text-sm mt-0.5">Try before you sign up — no login needed</p>
            </div>
            <Link
              href={`/free-tests?branch=${selectedBranch}`}
              className="text-electric text-sm flex items-center gap-1 hover:gap-2 transition-all font-semibold"
            >
              See all <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Branch pills */}
          <div className="flex gap-2 overflow-x-auto pb-2 mb-5 no-scrollbar">
            {BRANCHES.map(b => (
              <button
                key={b.id}
                onClick={() => setSelectedBranch(b.id)}
                className={`flex-shrink-0 px-4 py-2 rounded-xl text-sm font-semibold border transition-all duration-200 ${selectedBranch === b.id
                  ? "bg-electric border-electric text-white shadow-[0_0_16px_rgba(59,130,246,0.3)]"
                  : "bg-navy-800 border-navy-700 text-slate-400 hover:border-navy-600 hover:text-white"
                  }`}
              >
                {b.id}
              </button>
            ))}
          </div>

          {/* Cards */}
          {loadingSamples ? (
            <div className="flex flex-col gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="glass rounded-2xl p-4 h-48 shimmer" />
              ))}
            </div>
          ) : testsBySubject.length === 0 ? (
            <div className="text-center py-16 glass rounded-2xl border border-navy-700">
              <BookOpen className="w-10 h-10 text-slate-700 mx-auto mb-3" />
              <p className="text-slate-500 text-sm">No free tests available for this branch yet</p>
              <p className="text-slate-600 text-xs mt-1">Check back soon — we add tests daily</p>
            </div>
          ) : (
            <AnimatePresence>
              <div className="flex flex-col gap-4">
                {testsBySubject.map(([subjectId, { subjectName, tests: subjectTests }], groupIdx) => {
                  const isExpanded = expandedSubject === subjectId;
                  const displayTests = isExpanded ? subjectTests : subjectTests.slice(0, 5);
                  const hasMore = subjectTests.length > 5;

                  return (
                    <motion.div
                      key={subjectId}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: groupIdx * 0.04 }}
                      className="glass rounded-2xl p-4 border border-navy-700 hover:border-navy-600 transition-colors"
                    >
                      {/* Card header */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <h4 className="font-heading font-semibold text-theme-primary text-base">{subjectName}</h4>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-electric/10 text-electric border border-electric/20">
                            {subjectTests.length} tests
                          </span>
                        </div>
                        <Link
                          href={`/free-tests?branch=${selectedBranch}&subject=${subjectId}`}
                          className="text-xs text-slate-500 hover:text-electric transition-colors flex items-center gap-0.5"
                        >
                          View all <ChevronRight className="w-3 h-3" />
                        </Link>
                      </div>

                      {/* Test rows */}
                      <div className="flex flex-col gap-2">
                        {displayTests.map((testItem, i) => (
                          <motion.div
                            key={testItem.id}
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: i * 0.025 }}
                          >
                            <div
                              onClick={() => router.push(`/test/${testItem.id}`)}
                              className="flex items-center gap-3 rounded-xl px-3 py-2.5 border border-navy-600 bg-navy-800/40 hover:border-electric/30 hover:bg-navy-800/70 transition-all cursor-pointer group"
                            >
                              {/* Icon */}
                              <div className="w-8 h-8 flex items-center justify-center rounded-lg bg-navy-700 shrink-0 group-hover:bg-electric/15 transition-colors">
                                <BookOpen className="w-3.5 h-3.5 text-electric" />
                              </div>

                              {/* Info */}
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium text-theme-primary truncate group-hover:text-electric transition-colors">
                                  {testItem.title}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                                  <span className="flex items-center gap-0.5">
                                    <BookOpen className="w-2.5 h-2.5" />{testItem.totalQuestions}Q
                                  </span>
                                  <span>·</span>
                                  <span className="flex items-center gap-0.5">
                                    <Clock className="w-2.5 h-2.5" />{testItem.durationMinutes}m
                                  </span>
                                  {testItem.year && <><span>·</span><span>{testItem.year}</span></>}
                                  {testItem.testType && (
                                    <>
                                      <span>·</span>
                                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded capitalize ${TYPE_COLORS[testItem.testType] || "text-slate-400 bg-slate-400/10"}`}>
                                        {testItem.testType.replace("_", " ")}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Arrow */}
                              <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-electric group-hover:translate-x-0.5 transition-all shrink-0" />
                            </div>
                          </motion.div>
                        ))}
                      </div>

                      {/* Expand / collapse */}
                      {hasMore && (
                        <button
                          onClick={() => setExpandedSubject(isExpanded ? null : subjectId)}
                          className="flex items-center gap-1 mt-2.5 text-xs text-electric hover:text-blue-300 transition-colors font-semibold"
                        >
                          {isExpanded
                            ? `Show less ↑`
                            : `+${subjectTests.length - 5} more in ${subjectName} ↓`}
                        </button>
                      )}
                    </motion.div>
                  );
                })}

                {/* CTA at bottom of tests */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="glass rounded-2xl p-5 border border-electric/15 bg-gradient-to-r from-electric/5 to-cyan-500/5"
                >
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div>
                      <h3 className="font-heading font-bold text-base text-white">
                        Want 500+ tests with progress tracking?
                      </h3>
                      <p className="text-slate-400 text-xs mt-1">
                        Register free — save results, build streaks, climb the leaderboard.
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Link href="/register" className="btn-primary px-4 py-2 text-sm">Sign Up Free</Link>
                      <Link href="/login" className="btn-ghost px-4 py-2 text-sm">Login</Link>
                    </div>
                  </div>
                </motion.div>
              </div>
            </AnimatePresence>
          )}
        </div>
      </section>

      {/* ── FEATURES ─────────────────────────────────────────────── */}
      <section className="py-16 px-4 relative">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-electric/3 to-transparent pointer-events-none" />
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="font-heading font-bold text-3xl text-white mb-4">
              Why Students Choose <span className="text-gradient-electric">JustKnown</span>
            </h2>
            <p className="text-slate-400 max-w-xl mx-auto text-sm">
              Built specifically for AP ECET students — not a generic platform with ECET content glued on.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { icon: Target, title: "Branch-Specific Tests", desc: "CME, ECE, EEE, MECH, CSE, CIVIL — all branches with dedicated content and subject-wise tests.", color: "text-electric", bg: "bg-electric/10" },
              { icon: Flame, title: "Daily Streak System", desc: "Build a daily habit with streak tracking. Compete with friends. Never miss a day.", color: "text-orange-400", bg: "bg-orange-400/10" },
              { icon: Trophy, title: "Live Leaderboard", desc: "See where you rank daily, weekly, and all-time. FOMO drives better preparation.", color: "text-yellow-400", bg: "bg-yellow-400/10" },
              { icon: Swords, title: "Challenge Mode", desc: "Challenge any student to a test battle. Auto-match with random opponents. Prove your rank.", color: "text-cyan-400", bg: "bg-cyan-400/10" },
              { icon: Brain, title: "AI Doubt Solving", desc: "Ask any ECET question. Get instant step-by-step solutions powered by AI.", color: "text-purple-400", bg: "bg-purple-400/10" },
              { icon: Shield, title: "WAR MODE", desc: "The ultimate 1-month crash mode. Daily missions, mistake tracker, and final battle mocks.", color: "text-red-400", bg: "bg-red-400/10" },
            ].map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="glass rounded-2xl p-6 hover:border-white/10 transition-colors group"
              >
                <div className={`w-12 h-12 rounded-2xl ${f.bg} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                  <f.icon className={`w-6 h-6 ${f.color}`} />
                </div>
                <h3 className="font-heading font-semibold text-white text-base mb-2">{f.title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PLANS ────────────────────────────────────────────────── */}
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="font-heading font-bold text-3xl text-white mb-3">
              Start Free. Upgrade When Ready.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6 xl:gap-8 max-w-5xl mx-auto">            {LANDING_PLANS.map((plan, i) => {
            const enabled = isPlanEnabled(platformConfig, plan.id);
            // const price       = planPrice(platformConfig, plan);
            const badgeLabel = !enabled ? "Coming Soon"
              : plan.badge ?? (plan.war ? "WAR MODE" : plan.popular ? "Popular" : plan.name);
            return (
              <motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: Math.min(i * 0.05, 0.4) }}
                className={`glass rounded-2xl p-5 flex flex-col relative overflow-hidden ${!enabled ? "opacity-60 border border-slate-700/50"
                  : plan.war ? "border border-red-700/40"
                    : plan.popular ? "border border-electric/40"
                      : ""
                  }`}
              >
                {plan.popular && enabled && (
                  <div className="absolute top-0 right-0 bg-electric text-white text-[10px] font-bold px-2.5 py-1 rounded-bl-xl">
                    POPULAR
                  </div>
                )}
                <div className={`inline-flex items-center bg-gradient-to-r ${!enabled ? "from-slate-700 to-slate-600" : plan.color} rounded-xl px-3 py-1 text-xs font-bold text-white mb-4 w-fit`}>
                  {badgeLabel}
                </div>
                <div className="font-heading font-bold text-xl text-white mb-1">{plan.name}</div>
                <div className="text-3xl font-extrabold text-gradient-electric mb-0.5">
                  {plan.defaultPrice === 0
                    ? "Free"
                    : !enabled
                    ? <span className="text-slate-400 text-xl">Coming soon</span>
                    : `₹${typeof platformConfig?.pricing?.[plan.id] === "number" ? platformConfig.pricing[plan.id] : plan.defaultPrice}`
                  }
                </div>
                <div className="text-slate-500 text-xs mb-4">{plan.duration}</div>
                <p className="text-sm text-slate-400 mb-6 flex-1">{plan.tagline}</p>
                {!enabled ? (
                  <button disabled className="w-full text-center py-2.5 rounded-xl text-sm font-semibold bg-navy-800 text-slate-500 border border-navy-700 cursor-not-allowed">
                    Coming Soon
                  </button>
                ) : plan.id === "basic" ? (
                  <Link href="/register" className="text-center py-2.5 rounded-xl text-sm font-semibold transition-all btn-primary">
                    Start Free
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => router.push(
                      plan.id === "plus" && platformConfig?.trial?.enabled === true
                        ? withAuthIntent("/register", "plus_trial", "/dashboard")
                        : user ? "/pricing" : "/register?next=pricing"
                    )}
                    className={`w-full text-center py-2.5 rounded-xl text-sm font-semibold transition-all ${plan.war ? "btn-war" : plan.popular ? "btn-primary" : "btn-ghost"
                      }`}
                  >
                    {plan.id === "plus" && platformConfig?.trial?.enabled === true
                      ? "Start 2-day free trial"
                      : `Get ${plan.name} →`}
                  </button>
                )}
              </motion.div>
            );
          })}
          </div>

          <div className="text-center mt-8">
            <Link href="/pricing" className="text-electric text-sm flex items-center gap-1 justify-center hover:gap-2 transition-all">
              Compare all plans & pay <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Leaderboard Preview - non-logged-in only */}
      {!user && <LeaderboardPreview />}

      {/* ── CTA BANNER ───────────────────────────────────────────── */}
      <section className="py-16 px-4">
        <div className="max-w-3xl mx-auto glass rounded-3xl p-10 text-center glow-electric relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-electric/10 to-cyan-500/5 rounded-3xl pointer-events-none" />
          <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-64 h-64 bg-electric/10 rounded-full blur-3xl pointer-events-none" />
          <h2 className="font-heading font-extrabold text-2xl text-white mb-4 relative z-10">
            1,200+ students already preparing. Are you?
          </h2>
          <p className="text-slate-400 mb-8 relative z-10 text-sm">
            Register free. Take your first test in 2 minutes. No credit card needed.
          </p>
          <Link href="/register" className="btn-primary text-base px-10 py-4 relative z-10 inline-flex items-center gap-2">
            Join JustKnown Free <BrandLogo className="w-5 h-5" />
          </Link>
        </div>
      </section>

    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────

function CountUp({ to, duration = 1800 }: { to: number; duration?: number }) {
  const [count, setCount] = useState(0);
  const frameRef = useRef<number>(0);
  useEffect(() => {
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCount(Math.floor(eased * to));
      if (progress < 1) frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameRef.current);
  }, [to, duration]);
  return <>{count.toLocaleString()}</>;
}
