"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpen, CheckCircle, ChevronDown, ChevronRight, Clock } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import type { Branch } from "@/types";

type SyllabusChapter = { id: number; name: string; chapterNo: number | null };
type SyllabusSubject = { id: number; name: string; branchId: string | null; isCommon: boolean; chapters: SyllabusChapter[] };
type LearningPathSummary = { chapterId: number; paths: Array<{ pathId: number }> };
type PlusTest = {
  id: number;
  title: string;
  subjectId: number | null;
  chapterId: number | null;
  chapterName: string | null;
  difficulty: string | null;
  totalQuestions: number;
  durationMinutes: number;
  userStatus: string;
  userScore?: number;
};
type ChapterGroup = { id: number | null; name: string; chapterNo: number | null; tests: PlusTest[] };

export default function PlusTestsView() {
  const { user, userData, effectivePlan, platformConfig } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const branch = userData?.profile?.branch as Branch | undefined;
  const [subjects, setSubjects] = useState<SyllabusSubject[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<number | null>(null);
  const [tests, setTests] = useState<PlusTest[]>([]);
  const [pathsByChapter, setPathsByChapter] = useState<Record<number, number>>({});
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [loadingTests, setLoadingTests] = useState(false);
  const [error, setError] = useState("");
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [highlightedChapter, setHighlightedChapter] = useState<number | null>(null);
  const chapterRefs = useRef<Record<number, HTMLElement | null>>({});
  const featureOn = platformConfig?.features?.learning_paths === true;
  const chapterQuery = Number(searchParams.get("chapter"));

  useEffect(() => {
    if (!user || !branch || effectivePlan !== "plus" || !featureOn) return;
    let cancelled = false;
    (async () => {
      setLoadingSubjects(true);
      try {
        const token = await user.getIdToken();
        const [syllabusResponse, pathsResponse] = await Promise.all([
          fetch(`/api/syllabus?branch=${encodeURIComponent(branch)}`, { cache: "no-store" }),
          fetch(`/api/learning-paths?branch=${encodeURIComponent(branch)}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
        ]);
        if (!syllabusResponse.ok || !pathsResponse.ok) throw new Error("Subjects could not be loaded. Try again.");
        const [syllabusData, pathsData] = await Promise.all([syllabusResponse.json(), pathsResponse.json()]);
        if (cancelled) return;
        setSubjects((syllabusData.subjects ?? []).filter((subject: SyllabusSubject) => subject.isCommon || subject.branchId === branch));
        const byChapter: Record<number, number> = {};
        for (const subject of pathsData.subjects ?? []) {
          for (const chapter of subject.chapters ?? []) {
            const firstPath = chapter.paths?.[0];
            if (firstPath) byChapter[chapter.chapterId] = firstPath.pathId;
          }
        }
        setPathsByChapter(byChapter);
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Subjects could not be loaded.");
      } finally {
        if (!cancelled) setLoadingSubjects(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.uid, branch, effectivePlan, featureOn]);

  useEffect(() => {
    if (!subjects.length) return;
    const requested = Number(searchParams.get("subject"));
    if (Number.isInteger(requested) && subjects.some((subject) => subject.id === requested)) {
      setSelectedSubject(requested);
    } else if (selectedSubject === null || !subjects.some((subject) => subject.id === selectedSubject)) {
      setSelectedSubject(subjects[0].id);
    }
  }, [subjects, searchParams]);

  const loadTests = useCallback(async () => {
    if (!user || !branch || selectedSubject === null) return;
    setLoadingTests(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const params = new URLSearchParams({
        branch,
        subject: String(selectedSubject),
        exclude: "pyq,daily,weekly,war_mode,final_battle",
        limit: "200",
      });
      const response = await fetch(`/api/tests?${params}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Tests could not be loaded.");
      setTests(data.tests ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Tests could not be loaded.");
    } finally {
      setLoadingTests(false);
    }
  }, [user?.uid, branch, selectedSubject]);

  useEffect(() => { void loadTests(); }, [loadTests]);

  const selectedSubjectData = subjects.find((subject) => subject.id === selectedSubject);
  const groups = useMemo(() => {
    const byId = new Map<number, ChapterGroup>();
    for (const chapter of selectedSubjectData?.chapters ?? []) {
      byId.set(chapter.id, { id: chapter.id, name: chapter.name, chapterNo: chapter.chapterNo, tests: [] });
    }
    const general: ChapterGroup = { id: null, name: "General", chapterNo: null, tests: [] };
    for (const test of tests) {
      if (test.chapterId !== null && byId.has(test.chapterId)) byId.get(test.chapterId)!.tests.push(test);
      else if (test.chapterId !== null) {
        const dynamicGroup = byId.get(test.chapterId) ?? { id: test.chapterId, name: test.chapterName || "Chapter", chapterNo: null, tests: [] };
        dynamicGroup.tests.push(test);
        byId.set(test.chapterId, dynamicGroup);
      } else general.tests.push(test);
    }
    return [...Array.from(byId.values()).sort((a, b) => (a.chapterNo ?? Number.MAX_SAFE_INTEGER) - (b.chapterNo ?? Number.MAX_SAFE_INTEGER) || (a.id ?? 0) - (b.id ?? 0)), general];
  }, [selectedSubjectData, tests]);

  useEffect(() => {
    if (!Number.isInteger(chapterQuery) || chapterQuery <= 0 || !groups.some((group) => group.id === chapterQuery)) return;
    setOpenGroups((current) => new Set(current).add(String(chapterQuery)));
    setHighlightedChapter(chapterQuery);
    const timer = window.setTimeout(() => chapterRefs.current[chapterQuery]?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
    const clear = window.setTimeout(() => setHighlightedChapter(null), 2400);
    return () => { window.clearTimeout(timer); window.clearTimeout(clear); };
  }, [chapterQuery, groups]);

  const chooseSubject = (subjectId: number) => {
    setSelectedSubject(subjectId);
    setOpenGroups(new Set());
    router.replace(`/tests?subject=${subjectId}`, { scroll: false });
  };

  if (!user || effectivePlan !== "plus" || !featureOn) return null;

  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto">
        <header className="mb-5">
          <h1 className="font-heading font-bold text-2xl text-white">Plus Tests</h1>
          <p className="text-sm text-slate-500 mt-1">Choose a subject, then open a test by chapter.</p>
        </header>
        {loadingSubjects ? (
          <div className="flex gap-2 overflow-hidden mb-5">{[0, 1, 2, 3].map((item) => <div key={item} className="glass rounded-full w-24 h-10 shimmer" />)}</div>
        ) : subjects.length > 0 ? (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-5">
            {subjects.map((subject) => (
              <button key={subject.id} onClick={() => chooseSubject(subject.id)} className={`min-h-11 px-4 rounded-full border text-sm whitespace-nowrap ${selectedSubject === subject.id ? "bg-electric text-white border-electric" : "bg-navy-800 text-slate-400 border-navy-700 hover:text-white"}`}>
                {subject.name}
              </button>
            ))}
          </div>
        ) : !error ? <p className="text-sm text-slate-500 mb-5">No subjects are available for your branch yet.</p> : null}

        {loadingTests ? (
          <div className="space-y-3">{[0, 1, 2].map((item) => <div key={item} className="glass rounded-2xl h-20 shimmer" />)}</div>
        ) : error ? (
          <div className="glass rounded-2xl p-6 text-center"><p className="text-sm text-slate-300 mb-3">{error}</p><button onClick={() => void loadTests()} className="btn-primary px-4 py-2 text-sm">Retry</button></div>
        ) : !selectedSubjectData ? (
          <div className="glass rounded-2xl p-8 text-center text-sm text-slate-400">Choose a subject to see its tests.</div>
        ) : tests.length === 0 ? (
          <div className="glass rounded-2xl p-8 text-center"><BookOpen className="w-8 h-8 text-slate-500 mx-auto mb-3" /><p className="text-slate-300">No tests are available for {selectedSubjectData.name} yet.</p></div>
        ) : (
          <div className="space-y-3">
            {groups.map((group) => {
              const key = group.id === null ? "general" : String(group.id);
              const isOpen = openGroups.has(key);
              const pathId = group.id === null ? undefined : pathsByChapter[group.id];
              return (
                <section key={key} ref={group.id === null ? undefined : (node) => { chapterRefs.current[group.id!] = node; }} className={`glass rounded-2xl border ${highlightedChapter === group.id ? "border-electric/50" : "border-navy-700"}`}>
                  <button onClick={() => setOpenGroups((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; })} className="w-full min-h-12 flex items-center gap-3 px-4 py-3 text-left">
                    <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    <span className="flex-1 font-semibold text-white">{group.id === null ? "General" : `${group.chapterNo ? `Chapter ${group.chapterNo}: ` : ""}${group.name}`}</span>
                    <span className="text-xs text-slate-500">{group.tests.length} tests</span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-navy-700 p-3 space-y-2">
                      {group.tests.length === 0 ? (
                        <div className="px-2 py-3 text-sm text-slate-500">No tests for this chapter yet.{pathId && <> <Link href={`/learning-paths/${pathId}`} className="text-electric hover:text-white">Open its learning path</Link></>}</div>
                      ) : group.tests.map((test) => (
                        <Link key={test.id} href={`/test/${test.id}`} className="flex items-center gap-3 rounded-xl border border-navy-700 bg-navy-800/40 px-3 py-3 min-h-11 hover:border-electric/30">
                          <BookOpen className="w-4 h-4 text-electric shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-white truncate">{test.title}</p>
                            <p className="text-xs text-slate-500 mt-1">{test.chapterName || test.title}{test.difficulty ? ` · ${test.difficulty}` : ""} · {test.totalQuestions} questions · {test.durationMinutes} min</p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400 shrink-0">
                            {test.userStatus === "completed" ? <><CheckCircle className="w-3.5 h-3.5" />Completed{test.userScore !== undefined ? ` · ${test.userScore}%` : ""}</> : test.userStatus === "in_progress" ? "In progress" : "Not attempted"}
                          </span>
                          <Clock className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                          <ChevronRight className="w-4 h-4 text-slate-600 shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
