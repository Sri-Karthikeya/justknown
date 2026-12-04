"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, FileText } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";

type PYQ = { id: number; title: string; subjectId: number | null; subjectName: string | null; year: number | null; totalQuestions: number; durationMinutes: number };

export default function PYQsPage() {
  const router = useRouter();
  const { user, userData, effectivePlan, platformConfig, loading: authLoading } = useAuth();
  const [pyqs, setPyqs] = useState<PYQ[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const branch = userData?.profile?.branch;
  const entitled = effectivePlan === "plus" || effectivePlan === "pro";
  const featureOn = platformConfig?.features?.learning_paths === true;

  useEffect(() => {
    if (authLoading) return;
    if (!user || !entitled || !featureOn) router.replace("/tests");
  }, [authLoading, user, entitled, featureOn, router]);

  useEffect(() => {
    if (!user || !branch || !entitled || !featureOn) return;
    let active = true;
    (async () => {
      setLoading(true); setError("");
      try {
        const token = await user.getIdToken();
        const params = new URLSearchParams({ branch, type: "pyq", order: "year_desc", limit: "200" });
        const response = await fetch(`/api/tests?${params}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "PYQs could not be loaded.");
        if (active) setPyqs((data.tests ?? []).slice().sort((a: PYQ, b: PYQ) => (b.year ?? 0) - (a.year ?? 0) || b.id - a.id));
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "PYQs could not be loaded.");
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [user?.uid, branch, entitled, featureOn]);

  const subjects = useMemo(() => Array.from(new Map(pyqs.filter((paper) => paper.subjectId != null && paper.subjectName).map((paper) => [String(paper.subjectId), paper.subjectName!])).entries()).map(([id, name]) => ({ id, name })), [pyqs]);
  const filtered = selectedSubject === "all" ? pyqs : pyqs.filter((paper) => String(paper.subjectId) === selectedSubject);

  if (authLoading || !user || !entitled || !featureOn) return <div className="min-h-screen bg-navy-950 bg-grid" />;
  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto">
        <header className="mb-5"><h1 className="font-heading font-bold text-2xl text-white">Previous Year Questions</h1><p className="text-sm text-slate-500 mt-1">Browse papers by subject, newest year first.</p></header>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3 mb-3">
          <button onClick={() => setSelectedSubject("all")} className={`min-h-10 px-4 rounded-full border text-sm whitespace-nowrap ${selectedSubject === "all" ? "bg-electric text-white border-electric" : "bg-navy-800 text-slate-400 border-navy-700 hover:text-white"}`}>All subjects</button>
          {subjects.map((subject) => <button key={subject.id} onClick={() => setSelectedSubject(subject.id)} className={`min-h-10 px-4 rounded-full border text-sm whitespace-nowrap ${selectedSubject === subject.id ? "bg-electric text-white border-electric" : "bg-navy-800 text-slate-400 border-navy-700 hover:text-white"}`}>{subject.name}</button>)}
        </div>
        {loading ? <div className="space-y-3">{[0, 1, 2, 3].map((index) => <div key={index} className="glass rounded-2xl h-16 shimmer" />)}</div> : error ? <div className="glass rounded-2xl p-6 text-center"><p className="text-slate-300">{error}</p><button onClick={() => window.location.reload()} className="text-electric text-sm mt-3">Retry</button></div> : filtered.length ? <div className="space-y-3">{filtered.map((paper) => <Link key={paper.id} href={`/test/${paper.id}`} className="glass rounded-2xl border border-navy-700 px-4 py-4 flex items-center gap-3 hover:border-electric/30"><FileText className="w-5 h-5 text-electric shrink-0" /><div className="flex-1 min-w-0"><p className="text-sm font-semibold text-white truncate">{paper.title}</p><p className="text-xs text-slate-500 mt-1">{paper.subjectName || "PYQ"}{paper.year ? ` · ${paper.year}` : ""} · {paper.totalQuestions} questions · {paper.durationMinutes} min</p></div><BookOpen className="w-4 h-4 text-slate-500 shrink-0" /></Link>)}</div> : <div className="glass rounded-2xl p-8 text-center"><BookOpen className="w-8 h-8 text-slate-500 mx-auto mb-3" /><p className="text-slate-300">No previous year papers are available for this subject yet.</p></div>}
      </div>
    </DashboardLayout>
  );
}
