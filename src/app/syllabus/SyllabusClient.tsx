"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookMarked, ChevronDown, ChevronRight, Check, Lock, Sparkles, GraduationCap,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { BRANCHES, canAccessPlan, type PlanType } from "@/types";
import DashboardLayout from "@/components/layout/DashboardLayout";

export interface SyllabusTopic {
  id: number;
  name: string;
  topicNo: number;
  description?: string | null;
}

export interface SyllabusChapter {
  id: number;
  name: string;
  chapterNo: number;
  description?: string | null;
  topics?: SyllabusTopic[];
}

export interface SyllabusSubject {
  id: number;
  name: string;
  branchId: string | null;
  isCommon: boolean;
  chapters: SyllabusChapter[];
}

interface LearningPathChapter {
  chapterId: number;
  topicsTotal: number;
  topicsCompleted: number;
  completed: boolean;
  paths: Array<{ pathId: number; title: string; status: "completed" | "in_progress" | "not_started" }>;
}

const ACCENTS = [
  "border-blue-500/25 bg-blue-500/10 text-blue-200",
  "border-violet-500/25 bg-violet-500/10 text-violet-200",
  "border-cyan-500/25 bg-cyan-500/10 text-cyan-200",
  "border-amber-500/25 bg-amber-500/10 text-amber-200",
  "border-emerald-500/25 bg-emerald-500/10 text-emerald-200",
  "border-rose-500/25 bg-rose-500/10 text-rose-200",
];

function ProficiencyRing({ percent, size = 36 }: { percent: number | null; size?: number }) {
  const stroke = 3.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = percent ?? 0;
  const offset = c - (pct / 100) * c;
  const color = percent === null ? "#475569" : pct >= 70 ? "#34d399" : pct >= 40 ? "#fbbf24" : "#f87171";

  return (
    <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#1e293b" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={r}
          stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={c} strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.6s ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-[9px] font-bold text-white">
          {percent === null ? "—" : `${percent}%`}
        </span>
      </div>
    </div>
  );
}

export default function SyllabusClient({ subjects }: { subjects: SyllabusSubject[] }) {
  const router = useRouter();
  const { user, userData, effectivePlan, getIdToken, loading: authLoading, platformConfig } = useAuth();

  // ── Login required — no guest view for this page ─────────────────────
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login?next=syllabus");
    }
  }, [authLoading, user, router]);

  const [openSubjectId, setOpenSubjectId] = useState<number | null>(null);
  const [openChapterId, setOpenChapterId] = useState<number | null>(null);
  const [marked, setMarked] = useState<Record<number, boolean>>({});
  const [stats, setStats] = useState<Record<number, { correct: number; total: number }>>({});
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [learningPathChapters, setLearningPathChapters] = useState<Record<number, LearningPathChapter>>({});
  const [learningPathsError, setLearningPathsError] = useState(false);

  const canProficiency = !!user && canAccessPlan(effectivePlan as PlanType, "plus");
  const canChecklist = !!user && !canProficiency;
  const learningPathsEnabled = canProficiency && platformConfig?.features?.learning_paths === true;
  const myBranch = userData?.profile?.branch?.trim().toUpperCase() || null;
  const myBranchLabel = myBranch ? BRANCHES.find((b) => b.id === myBranch)?.name || myBranch : null;

  useEffect(() => {
    if (!user) { setMarked({}); setStats({}); return; }
    let cancelled = false;
    (async () => {
      const token = await getIdToken();
      if (!token) return;
      try {
        const res = await fetch("/api/syllabus/progress", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const data = await res.json();
        if (cancelled) return;
        const markedMap: Record<number, boolean> = {};
        for (const key of Object.keys(data.marked || {})) markedMap[Number(key)] = true;
        const statsMap: Record<number, { correct: number; total: number }> = {};
        for (const [key, val] of Object.entries(data.stats || {}) as any) {
          statsMap[Number(key)] = { correct: val.correct || 0, total: val.total || 0 };
        }
        setMarked(markedMap);
        setStats(statsMap);
      } catch {
        // Non-fatal — page still works, just without progress overlay.
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (!user || !learningPathsEnabled || !myBranch) {
      setLearningPathChapters({});
      setLearningPathsError(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const token = await user.getIdToken();
        if (!token) throw new Error("Authentication required");
        const res = await fetch(`/api/learning-paths?branch=${encodeURIComponent(myBranch)}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Learning paths are unavailable");
        const data = await res.json();
        if (cancelled) return;
        const byChapter: Record<number, LearningPathChapter> = {};
        for (const subject of data.subjects ?? []) {
          for (const chapter of subject.chapters ?? []) byChapter[chapter.chapterId] = chapter;
        }
        setLearningPathChapters(byChapter);
        setLearningPathsError(false);
      } catch {
        if (!cancelled) setLearningPathsError(true);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.uid, myBranch, learningPathsEnabled]);

  const toggleChapter = async (chapterId: number) => {
    if (!user) return;
    const next = !marked[chapterId];
    setMarked((m) => ({ ...m, [chapterId]: next }));
    setPendingId(chapterId);
    try {
      const token = await getIdToken();
      if (!token) return;
      await fetch("/api/syllabus/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ chapterId, done: next }),
      });
    } catch {
      // Roll back on failure
      setMarked((m) => ({ ...m, [chapterId]: !next }));
    } finally {
      setPendingId(null);
    }
  };

  const visibleSubjects = useMemo(
    () =>
      subjects
        .filter((s) => s.isCommon || s.branchId?.trim().toUpperCase() === myBranch)
        .filter((s) => s.chapters.length > 0)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [subjects, myBranch]
  );



  const subjectProgress = (subject: SyllabusSubject) => {
    if (canProficiency) {
      const withData = subject.chapters.filter((c) => stats[c.id]?.total > 0);
      if (withData.length === 0) return null;
      const avg = Math.round(
        withData.reduce((sum, c) => sum + (stats[c.id].correct / stats[c.id].total) * 100, 0) / withData.length
      );
      return { label: `${avg}% avg`, value: avg };
    }
    if (canChecklist) {
      const done = subject.chapters.filter((c) => marked[c.id]).length;
      return { label: `${done}/${subject.chapters.length} done`, value: (done / subject.chapters.length) * 100 };
    }
    return null;
  };

  // Still resolving auth, or about to redirect a guest away — render nothing
  // rather than flash content that isn't meant to be seen.
  if (authLoading || !user) {
    return <div className="min-h-screen bg-navy-950 bg-grid" />;
  }

  return (
    <DashboardLayout>
      <div className="min-h-screen bg-navy-950 bg-grid">
      <div className="max-w-5xl mx-auto px-4 lg:px-6 py-6 md:py-8">

        {/* Header */}
        <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="font-heading text-2xl font-bold text-white flex items-center gap-2">
              <BookMarked className="w-6 h-6 text-electric" />
              Syllabus
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {myBranchLabel ? `${myBranchLabel} syllabus, chapter by chapter.` : "The ECET 2027 syllabus, chapter by chapter."}
              {canProficiency && " Your proficiency updates automatically from your test results."}
              {canChecklist && " Tick off chapters as you finish them."}
            </p>
          </div>

          {canProficiency && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-violet-900/30 border border-violet-700/40 text-violet-200">
              <Sparkles className="w-3.5 h-3.5" /> Auto-tracked proficiency
            </span>
          )}
        </div>



        {/* No branch on profile yet */}
        {!myBranch ? (
          <div className="rounded-xl border border-navy-700 bg-navy-900/70 p-6 text-center text-sm text-slate-400">
            Add your branch to your profile to see your syllabus.
            <Link href="/profile" className="block mt-2 text-electric font-semibold hover:text-white transition-colors">
              Complete your profile →
            </Link>
          </div>
        ) : visibleSubjects.length === 0 ? (
          <div className="rounded-xl border border-navy-700 bg-navy-900/70 p-6 text-center text-sm text-slate-400">
            Syllabus for {myBranchLabel} is coming soon.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleSubjects.map((subject, index) => {
              const isOpen = openSubjectId === subject.id;
              const accent = ACCENTS[index % ACCENTS.length];
              const progress = subjectProgress(subject);

              return (
                <div
                  key={subject.id}
                  className="rounded-2xl border border-navy-700/70 bg-navy-900/60 overflow-hidden"
                >
                  <button
                    onClick={() => {
                      setOpenSubjectId(isOpen ? null : subject.id);
                      setOpenChapterId(null);
                    }}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-navy-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border ${accent}`}>
                        <GraduationCap className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm font-bold text-white truncate">{subject.name}</h2>
                        <p className="text-xs text-slate-500">{subject.chapters.length} chapters</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 flex-shrink-0">
                      {progress && (
                        <span className="text-xs font-semibold text-slate-400 hidden sm:inline">
                          {progress.label}
                        </span>
                      )}
                      <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
                        <ChevronDown className="w-4 h-4 text-slate-500" />
                      </motion.div>
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.28, ease: "easeInOut" }}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-navy-800 px-4 py-2 divide-y divide-navy-800/70">
                          {subject.chapters
                            .slice()
                            .sort((a, b) => a.chapterNo - b.chapterNo || a.id - b.id)
                            .map((chapter) => {
                              const st = stats[chapter.id];
                              const pct = st && st.total > 0 ? Math.round((st.correct / st.total) * 100) : null;
                              const done = !!marked[chapter.id];
                              const topics = chapter.topics || [];
                              const hasTopics = topics.length > 0;
                              const chapterOpen = openChapterId === chapter.id;
                              const learningChapter = learningPathChapters[chapter.id];
                              const chapterPaths = learningChapter?.paths ?? [];
                              const hasLearningPath = learningPathsEnabled && chapterPaths.length > 0;
                              const nextLearningPath = chapterPaths.find((path) => path.status !== "completed") ?? chapterPaths[0];

                              return (
                                <div key={chapter.id}>
                                  <div className="flex items-center justify-between gap-3 py-2.5">
                                    <button
                                      type="button"
                                      onClick={() => hasTopics && setOpenChapterId(chapterOpen ? null : chapter.id)}
                                      className={`min-w-0 flex items-center gap-1.5 text-left flex-1 ${hasTopics ? "cursor-pointer" : "cursor-default"}`}
                                    >
                                      {hasTopics && (
                                        <motion.div
                                          animate={{ rotate: chapterOpen ? 90 : 0 }}
                                          transition={{ duration: 0.2 }}
                                          className="flex-shrink-0"
                                        >
                                          <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                                        </motion.div>
                                      )}
                                      <div className="min-w-0">
                                        <p className="text-sm text-slate-200 truncate">{chapter.name}</p>
                                        {chapter.description && (
                                          <p className="text-xs text-slate-500 truncate">{chapter.description}</p>
                                        )}
                                        {canProficiency && st && st.total > 0 && (
                                          <p className="text-[11px] text-slate-600">{st.correct}/{st.total} correct across your tests</p>
                                        )}
                                        {hasLearningPath ? (
                                          <p className="text-[11px] text-slate-600">
                                            {learningChapter.topicsCompleted} of {learningChapter.topicsTotal} topics completed
                                          </p>
                                        ) : hasTopics ? (
                                          <p className="text-[11px] text-slate-600">{topics.length} topic{topics.length === 1 ? "" : "s"}</p>
                                        ) : null}
                                      </div>
                                    </button>

                                    <div className="flex flex-shrink-0 items-center gap-2">
                                      {learningPathsEnabled && hasLearningPath && nextLearningPath && (
                                        <Link href={`/learning-paths/${nextLearningPath.pathId}`} className="text-xs text-electric font-semibold hover:text-white whitespace-nowrap">
                                          Open learning path
                                        </Link>
                                      )}
                                      {canProficiency ? (
                                        <ProficiencyRing percent={pct} />
                                      ) : null}
                                      {(canChecklist || (learningPathsEnabled && !hasLearningPath)) ? (
                                        <button
                                          onClick={() => toggleChapter(chapter.id)}
                                          disabled={pendingId === chapter.id}
                                          className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                                            done
                                              ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                                              : "bg-navy-800 border-navy-700 text-transparent hover:border-slate-500"
                                          }`}
                                          aria-label={done ? "Mark as not done" : "Mark as done"}
                                        >
                                          <Check className="w-4 h-4" />
                                        </button>
                                      ) : !canProficiency && !learningPathsEnabled ? (
                                        <Lock className="w-4 h-4 text-slate-600" />
                                      ) : null}
                                    </div>
                                  </div>

                                  {learningPathsEnabled && hasLearningPath && (
                                    <div className="pl-5 pb-2.5 space-y-1.5">
                                      {chapterPaths.map((path) => (
                                        <Link key={path.pathId} href={`/learning-paths/${path.pathId}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-xs hover:bg-navy-800/60">
                                          <span className="min-w-0 truncate text-slate-300">{path.title}</span>
                                          <span className="shrink-0 text-slate-500 capitalize">{path.status.replace("_", " ")}</span>
                                        </Link>
                                      ))}
                                      {learningChapter.completed && (
                                        <span className="inline-flex rounded-full border border-navy-700 px-2 py-0.5 text-[10px] text-slate-300">Completed</span>
                                      )}
                                    </div>
                                  )}

                                  {hasTopics && (
                                    <AnimatePresence initial={false}>
                                      {chapterOpen && (
                                        <motion.div
                                          initial={{ height: 0, opacity: 0 }}
                                          animate={{ height: "auto", opacity: 1 }}
                                          exit={{ height: 0, opacity: 0 }}
                                          transition={{ duration: 0.22, ease: "easeInOut" }}
                                          className="overflow-hidden"
                                        >
                                          <div className="pl-5 pb-2.5 space-y-1.5">
                                            {topics
                                              .slice()
                                              .sort((a, b) => a.topicNo - b.topicNo || a.id - b.id)
                                              .map((topic) => (
                                                <div key={topic.id} className="flex items-start gap-2 py-1">
                                                  <div className="w-1 h-1 rounded-full bg-slate-600 mt-1.5 flex-shrink-0" />
                                                  <div className="min-w-0">
                                                    <p className="text-xs text-slate-400">{topic.name}</p>
                                                    {topic.description && (
                                                      <p className="text-[11px] text-slate-600 truncate">{topic.description}</p>
                                                    )}
                                                  </div>
                                                </div>
                                              ))}
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}

        {/* Info cards at the bottom */}
        <div className="mt-8 space-y-3">
          {learningPathsEnabled && learningPathsError && (
            <div className="rounded-xl border border-navy-700 bg-navy-900/60 px-4 py-3 text-xs text-slate-400 flex items-center justify-between gap-3">
              <span>Learning path progress could not be loaded.</span>
              <button type="button" onClick={() => window.location.reload()} className="text-electric hover:text-white">Retry</button>
            </div>
          )}
          <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 px-4 py-3 text-xs leading-relaxed text-blue-100">
            This is the latest syllabus available according to the official website. The new syllabus for ECET 2027 will be updated here once it is released. If you have any doubts about the syllabus, please check the official AP ECET syllabus page:{" "}
            <a
              href="https://cets.apsche.ap.gov.in/ECET/UI/Syllabus.aspx"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-electric underline underline-offset-2 hover:text-white"
            >
              Official AP ECET Syllabus
            </a>
          </div>

          {canChecklist && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-navy-700 bg-navy-900/60 px-4 py-3 flex-wrap">
              <p className="text-sm text-slate-400">
                You're marking chapters manually. <span className="text-blue-300 font-semibold">Plus/Pro</span> plans track chapter proficiency automatically from your test scores — no marking needed.
              </p>
              <Link href="/pricing" className="text-xs font-bold text-electric hover:text-white transition-colors flex-shrink-0">
                See plans →
              </Link>
            </div>
          )}
        </div>
      </div>
      </div>
    </DashboardLayout>
  );
}
