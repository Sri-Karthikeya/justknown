"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle, Clock, FileText } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";

type Path = { pathId: number; title: string; estMinutes: number; status: "completed" | "in_progress" | "not_started"; locked: boolean };
type Chapter = { chapterId: number; chapterName: string; chapterNo: number | null; topicsTotal: number; topicsCompleted: number; completed: boolean; paths: Path[] };
type Subject = { id: number; name: string; chapters: Chapter[] };
type TestItem = { id: number; title: string; subjectId: number | null; subjectName: string | null; chapterName: string | null; testType: string; year: number | null; totalQuestions: number; durationMinutes: number; userStatus: string };
type SyllabusSummary = { subjects: number; chapters: number };

export default function PlusDashboard() {
  const { user, userData } = useAuth();
  const branch = userData?.profile?.branch;
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tests, setTests] = useState<TestItem[]>([]);
  const [pyqs, setPyqs] = useState<TestItem[]>([]);
  const [syllabus, setSyllabus] = useState<SyllabusSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!user || !branch) { setLoading(false); return; }
    let active = true;
    (async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const token = await user.getIdToken();
        const headers = { Authorization: `Bearer ${token}` };
        const [pathsResponse, testsResponse, pyqsResponse, syllabusResponse] = await Promise.all([
          fetch(`/api/learning-paths?branch=${encodeURIComponent(branch)}`, { headers, cache: "no-store" }),
          fetch(`/api/tests?branch=${encodeURIComponent(branch)}&exclude=pyq,daily,weekly,war_mode,final_battle&limit=200`, { headers, cache: "no-store" }),
          fetch(`/api/tests?branch=${encodeURIComponent(branch)}&type=pyq&order=year_desc&limit=3`, { headers, cache: "no-store" }),
          fetch(`/api/syllabus?branch=${encodeURIComponent(branch)}`, { cache: "no-store" }),
        ]);
        if (!pathsResponse.ok || !testsResponse.ok || !pyqsResponse.ok || !syllabusResponse.ok) throw new Error("Dashboard data could not be loaded.");
        const [pathsData, testsData, pyqsData, syllabusData] = await Promise.all([pathsResponse.json(), testsResponse.json(), pyqsResponse.json(), syllabusResponse.json()]);
        if (!active) return;
        setSubjects(pathsData.subjects ?? []);
        setTests(testsData.tests ?? []);
        setPyqs(pyqsData.tests ?? []);
        setSyllabus({ subjects: (syllabusData.subjects ?? []).length, chapters: (syllabusData.subjects ?? []).reduce((sum: number, subject: { chapters?: unknown[] }) => sum + (subject.chapters?.length ?? 0), 0) });
      } catch {
        if (active) { setSubjects([]); setTests([]); setPyqs([]); setSyllabus(null); setLoadError(true); }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [user?.uid, branch]);

  const chapters = useMemo(() => subjects.flatMap((subject) => subject.chapters.map((chapter) => ({ subject, chapter }))), [subjects]);
  const completedCount = chapters.filter(({ chapter }) => chapter.completed).length;
  const completedSyllabusChapters = new Set(chapters.filter(({ chapter }) => chapter.completed).map(({ chapter }) => chapter.chapterId)).size;
  const next = chapters.flatMap(({ subject, chapter }) => chapter.paths.map((path) => ({ subject, chapter, path })))
    .find(({ path }) => path.status !== "completed" && !path.locked);
  const testsBySubject = useMemo(() => {
    const groups = new Map<string, TestItem[]>();
    for (const test of tests) {
      const key = test.subjectName || "Other tests";
      groups.set(key, [...(groups.get(key) ?? []), test]);
    }
    return Array.from(groups.entries());
  }, [tests]);
  const name = userData?.profile?.name?.split(" ")[0] || "there";

  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto space-y-5">
        <header className="glass rounded-2xl p-5 sm:p-6">
          <p className="text-sm text-slate-500">{branch || "Your branch"}</p>
          <h1 className="font-heading font-bold text-2xl text-white mt-1">Welcome back, {name}</h1>
          <Link href="/syllabus" className="inline-flex items-center gap-2 text-sm text-electric mt-3 hover:text-white">{syllabus ? `${completedSyllabusChapters}/${syllabus.chapters} chapters done · ${syllabus.subjects} subjects` : "Explore your syllabus"}<ArrowRight className="w-4 h-4" /></Link>
        </header>
        {loadError && <div className="glass rounded-2xl px-4 py-3 flex items-center justify-between gap-3"><p className="text-sm text-slate-300">Dashboard information could not be loaded.</p><button onClick={() => window.location.reload()} className="text-sm text-electric hover:text-white">Retry</button></div>}

        <section className="glass rounded-2xl p-5">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div><h2 className="font-heading font-bold text-lg text-white">Learning Paths</h2><p className="text-xs text-slate-500 mt-1">{completedCount} of {chapters.length} chapters completed</p></div>
            <BookOpen className="w-5 h-5 text-electric" />
          </div>
          <div className="h-2 rounded-full bg-navy-800 overflow-hidden mb-4"><div className="h-full rounded-full bg-electric" style={{ width: `${chapters.length ? completedCount / chapters.length * 100 : 0}%` }} /></div>
          {loading ? <div className="h-14 glass rounded-xl shimmer" /> : next ? (
            <Link href={`/learning-paths/${next.path.pathId}`} className="flex items-center gap-3 rounded-xl border border-navy-700 bg-navy-800/40 px-3 py-3 hover:border-electric/30">
              <div className="min-w-0 flex-1"><p className="text-xs text-slate-500 truncate">{next.subject.name}</p><p className="text-sm text-white truncate mt-1">{next.chapter.chapterName} — {next.path.title}</p><p className="text-xs text-slate-500 mt-1">{next.chapter.topicsCompleted} of {next.chapter.topicsTotal} topics in this chapter</p></div><span className="inline-flex items-center gap-1 text-xs text-slate-400"><Clock className="w-3.5 h-3.5" />{next.path.estMinutes} min</span><ArrowRight className="w-4 h-4 text-electric" />
            </Link>
          ) : <p className="text-sm text-slate-500">Learning paths for your branch will appear here when published.</p>}
          <Link href="/learning-paths" className="inline-flex items-center gap-1 text-sm text-electric mt-4 hover:text-white">All learning paths <ArrowRight className="w-4 h-4" /></Link>
        </section>

        <section className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3"><div><h2 className="font-heading font-bold text-lg text-white">Previous Year Questions</h2><p className="text-xs text-slate-500 mt-1">{pyqs.length} papers available</p></div><FileText className="w-5 h-5 text-electric" /></div>
          {loading ? <div className="h-12 glass rounded-xl shimmer" /> : pyqs.length ? <div className="space-y-2">{pyqs.map((test) => <Link key={test.id} href={`/test/${test.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-navy-700 px-3 py-3 hover:border-electric/30"><span className="min-w-0"><span className="block text-sm text-white truncate">{test.title}</span><span className="block text-xs text-slate-500 mt-1">{test.year || "PYQ"} · {test.totalQuestions} questions</span></span><span className="text-xs text-slate-500 shrink-0 capitalize">{test.userStatus.replace("_", " ")}</span></Link>)}</div> : <p className="text-sm text-slate-500">PYQ papers for your branch will appear here.</p>}
          <Link href="/pyqs" className="inline-flex items-center gap-1 text-sm text-electric mt-4 hover:text-white">More PYQs <ArrowRight className="w-4 h-4" /></Link>
        </section>

        <section className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3"><div><h2 className="font-heading font-bold text-lg text-white">Tests by subject</h2><p className="text-xs text-slate-500 mt-1">Pick up where you left off</p></div><CheckCircle className="w-5 h-5 text-electric" /></div>
          {loading ? <div className="space-y-2">{[0, 1, 2].map((item) => <div key={item} className="h-12 glass rounded-xl shimmer" />)}</div> : testsBySubject.length ? <div className="space-y-4">{testsBySubject.map(([subject, rows]) => <div key={subject}><h3 className="text-sm font-semibold text-slate-300 mb-2">{rows[0]?.subjectName || "General"}</h3><div className="space-y-2">{rows.slice(0, 5).map((test) => <Link key={test.id} href={`/test/${test.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-navy-700 px-3 py-3 hover:border-electric/30"><span className="min-w-0"><span className="block text-sm text-white truncate">{test.title}</span><span className="inline-flex mt-1 rounded-full border border-navy-700 px-2 py-0.5 text-[10px] text-slate-400">{test.chapterName || "General"}</span></span><span className="text-xs text-slate-500 shrink-0">{test.totalQuestions} questions · {test.durationMinutes} min</span></Link>)}</div>{rows.length > 5 && <Link href={`/tests?subject=${rows[0].subjectId}`} className="inline-flex items-center gap-1 text-xs text-electric mt-2 hover:text-white">+{rows.length - 5} more in {rows[0].subjectName || "General"}<ArrowRight className="w-3 h-3" /></Link>}</div>)}</div> : <p className="text-sm text-slate-500">No tests are available yet.</p>}
          <Link href="/tests" className="inline-flex items-center gap-1 text-sm text-electric mt-4 hover:text-white">More tests <ArrowRight className="w-4 h-4" /></Link>
        </section>
      </div>
    </DashboardLayout>
  );
}
