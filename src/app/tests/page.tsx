"use client";
import { useEffect, useState, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { Lock, BookOpen, Clock, CheckCircle, ChevronRight } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { PLAN_LABELS, type Test } from "@/types";
import { Suspense } from 'react'
import PlusTestsView from "@/app/tests/PlusTestsView";

const TEST_TYPES: { value: string; label: string }[] = [
  { value: "all",           label: "All Types" },
  { value: "mock",          label: "Mock Tests" },
  { value: "pyq",           label: "PYQ Papers" },
  { value: "daily",         label: "Daily Tests" },
  { value: "weekly",        label: "Weekly Tests" },
  { value: "subject_wise",  label: "Subject-wise" },
  { value: "important",     label: "Important" },
  { value: "most_expected", label: "Most Expected" },
  { value: "final_battle",  label: "Final Battle" },
  { value: "war_mode",      label: "WAR MODE" },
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


export default function TestsPage() {
  return (
    <Suspense fallback={null}>
      <TestsContent />
    </Suspense>
  )
}

function TestsContent() {
  const { effectivePlan, platformConfig } = useAuth();
  if (effectivePlan === "plus" && platformConfig?.features?.learning_paths === true) return <PlusTestsView />;
  return <FreeTestContent />;
}

function FreeTestContent() {
  const { user, userData, effectivePlan } = useAuth();
  const [tests, setTests]       = useState<Test[]>([]);
  const [loading, setLoading]   = useState(true);
  const [typeFilter, setTypeFilter]     = useState("all");
  const [selectedSubject, setSelectedSubject] = useState<string>("all");

  const searchParams = useSearchParams();
  const router = useRouter();
  const branch = userData?.profile?.branch;

  // Fetch all tests — always fresh
  useEffect(() => {
    if (!branch || !user) return;

    setLoading(true);

    const fetchTests = async () => {
      try {
        const token = await user.getIdToken(true);
        const params = new URLSearchParams({ branch, plan: effectivePlan, limit: "200" });
        const res = await fetch(`/api/tests?${params}`, {
          headers: { Authorization: `Bearer ${token}`, "Cache-Control": "no-cache" },
          cache: "no-store",
        });
        const data = await res.json();
        setTests(data.tests || []);
      } catch (err) {
        console.error("TESTS FETCH ERROR:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchTests();
  }, [branch, effectivePlan, user]);

  // Pre-select subject from URL ?subject=
  useEffect(() => {
    const s = searchParams.get("subject");
    if (s) setSelectedSubject(s);
  }, [searchParams]);

  // Unique subjects for pills — use subjectId + subjectName from API
  const subjectsList = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tests) {
      const sid   = t.subjectId != null ? String(t.subjectId) : null;
      const sname = (t as any).subjectName as string | null | undefined;
      if (sid && sname) map.set(sid, sname);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tests]);

  // Filtered tests
  const filtered = tests.filter(t => {
    const sid = t.subjectId != null ? String(t.subjectId) : null;
    if (selectedSubject !== "all" && sid !== selectedSubject) return false;
    if (typeFilter !== "all" && t.testType !== typeFilter) return false;
    return true;
  });

  const completedCount = tests.filter(t => t.userStatus === "completed").length;

  return (
    <DashboardLayout>
      {/* Header */}
      <div className="mb-4">
        <h1 className="font-heading font-bold text-2xl text-white mb-0.5">Test Library</h1>
        <p className="text-slate-500 text-sm">
          {branch} · {tests.length} tests · {completedCount} completed
        </p>
      </div>

      {/* Type filter — horizontal pills */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-3 no-scrollbar">
        {TEST_TYPES.map(t => (
          <button
            key={t.value}
            onClick={() => setTypeFilter(t.value)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-150 border ${
              typeFilter === t.value
                ? "bg-electric text-white border-electric"
                : "bg-navy-800 text-slate-400 hover:text-white border-navy-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Subject pills */}
      {subjectsList.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-3 mb-4 no-scrollbar">
          <button
            onClick={() => setSelectedSubject("all")}
            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors border ${
              selectedSubject === "all"
                ? "bg-electric text-white border-electric"
                : "bg-navy-800 text-slate-400 hover:text-white border-navy-700"
            }`}
          >
            All Subjects
          </button>
          {subjectsList.map(s => (
            <button
              key={s.id}
              onClick={() => setSelectedSubject(s.id)}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors border ${
                selectedSubject === s.id
                  ? "bg-electric text-white border-electric"
                  : "bg-navy-800 text-slate-400 hover:text-white border-navy-700"
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {/* Result count */}
      <p className="text-slate-500 text-xs mb-3">{filtered.length} tests</p>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="glass rounded-2xl h-32 shimmer" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <BookOpen className="w-12 h-12 text-slate-700 mx-auto mb-3" />
          <p className="text-slate-500">No tests match your filters</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((test, i) => (
            <motion.div
              key={test.id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.4) }}
              className="relative"
            >
              {test.isLocked ? (
                <div
                  className="glass rounded-2xl p-4 relative overflow-hidden cursor-pointer group border border-navy-700"
                  onClick={() => router.push("/pricing")}
                >
                  <div className="locked-overlay rounded-2xl">
                    <Lock className="w-5 h-5 text-slate-400 mb-1.5" />
                    <span className="text-xs text-slate-400 text-center px-4">
                      {PLAN_LABELS[test.requiredPlan as keyof typeof PLAN_LABELS] || "Upgrade"} required
                    </span>
                    <span className="text-xs text-electric mt-1">Tap to upgrade →</span>
                  </div>
                  <TestCard test={test} />
                </div>
              ) : (
                <Link href={`/test/${test.id}`}>
                  <div className={`glass rounded-2xl p-4 transition-all duration-200 cursor-pointer h-full border ${
                    test.userStatus === "completed"
                      ? "bg-gradient-to-br from-[#2a1f00]/60 via-[#3d2c00]/60 to-[#2a1f00]/60 border-[#c69212]/40 shadow-[0_0_16px_rgba(196,146,18,0.15)] hover:shadow-[0_0_24px_rgba(196,146,18,0.25)]"
                      : "border-navy-700 hover:border-electric/30"
                  }`}>
                    <TestCard test={test} />
                  </div>
                </Link>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

function TestCard({ test }: { test: Test }) {
  const tc = TYPE_COLORS[test.testType] || "text-slate-400 bg-slate-400/10";
  const isCompleted = test.userStatus === "completed";
  const subjectName = (test as any).subjectName as string | null | undefined;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-2">
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-lg capitalize ${tc}`}>
          {test.testType.replace("_", " ")}
        </span>
        {isCompleted && (
          <CheckCircle className="w-4 h-4 text-[#f4c54a] flex-shrink-0" />
        )}
      </div>

      <h3 className={`font-heading font-semibold text-sm leading-snug mb-1 flex-1 line-clamp-2 ${
        isCompleted ? "text-[#f4c54a]" : "text-white"
      }`}>
        {test.title}
      </h3>

      {subjectName && (
        <p className="text-xs text-slate-500 mb-1 truncate">{subjectName}</p>
      )}

      {test.year && (
        <p className="text-xs text-yellow-400/70 mb-1">Year: {test.year}</p>
      )}

      <div className="flex items-center gap-2 text-xs text-slate-500 mt-auto">
        <span className="flex items-center gap-1"><BookOpen className="w-3 h-3" />{test.totalQuestions}Q</span>
        <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{test.durationMinutes}m</span>
        <span className="capitalize ml-auto">{test.difficulty}</span>
      </div>

      {isCompleted && test.userScore !== undefined && (
        <div className="mt-2 pt-1.5 border-t border-[#c69212]/30 text-xs text-[#f4c54a] font-bold">
          Score: {test.userScore}%
        </div>
      )}
    </div>
  );
}
