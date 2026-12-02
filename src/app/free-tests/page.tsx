

"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, BookOpen } from "lucide-react";
import { BRANCHES, type Test } from "@/types";
import { useSearchParams } from "next/navigation";
import { Suspense } from 'react'

export default function FreeTestsPage() {
  return (
    <Suspense fallback={null}>
      <TestsContent />  {/* component with useSearchParams() moves here */}
    </Suspense>
  )
}
function TestsContent() {
  const [selectedBranch, setSelectedBranch] = useState(BRANCHES[0].id);
  const [tests, setTests] = useState<Test[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSubject, setSelectedSubject] = useState<string>("all");

  const searchParams = useSearchParams();

  useEffect(() => {
    const s = searchParams.get("subject");
    if (s) setSelectedSubject(s);
  }, [searchParams]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      branch: selectedBranch,
      plan: "free",
      public: "1",
      limit: "100",
      t: String(Date.now()),
    });
    setLoading(true);
    fetch(`/api/tests?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
    })
      .then(r => r.json())
      .then(d => setTests(d.tests || []))
      .catch(() => { if (!controller.signal.aborted) setTests([]); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [selectedBranch]);

  const subjects = useMemo(() => {
    const map = new Map<string, string>(); // subjectId -> subjectName
    for (const t of tests) {
      const sid   = t.subjectId != null ? String(t.subjectId) : null;
      const sname = (t as any).subjectName as string | null | undefined;
      if (sid && sname) map.set(sid, sname);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tests]);

  const testsBySubject = useMemo(() => {
    const map = new Map<string, { subjectName: string; tests: Test[] }>();
    for (const t of tests) {
      const sid   = t.subjectId != null ? String(t.subjectId) : "__other__";
      const sname = (t as any).subjectName as string | null | undefined;
      const label = sname || "General";
      if (!map.has(sid)) map.set(sid, { subjectName: label, tests: [] });
      map.get(sid)!.tests.push(t);
    }
    return Array.from(map.entries())
      .sort(([aKey, aVal], [bKey, bVal]) => {
        if (aKey === "__other__") return 1;
        if (bKey === "__other__") return -1;
        return aVal.subjectName.localeCompare(bVal.subjectName);
      });
  }, [tests]);

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="font-heading font-bold text-3xl text-theme-primary">Free Practice Tests</h1>
          <p className="text-slate-400 mt-1">Explore free tests before you sign up</p>
        </div>

        {/* Branch selector */}
        <div className="flex flex-wrap gap-2 mb-6">
          {BRANCHES.map(b => (
            <button key={b.id} onClick={() => setSelectedBranch(b.id)} className={`px-4 py-2 rounded-xl text-sm font-semibold ${selectedBranch === b.id ? "bg-electric text-white" : "bg-navy-800 text-slate-400"}`}>
              {b.id}
            </button>
          ))}
        </div>

        {/* Subject filter */}
        <div className="mb-6 overflow-x-auto">
          <div className="flex gap-2">
            <button onClick={() => setSelectedSubject("all")} className={`px-4 py-2 rounded-full text-sm font-semibold ${selectedSubject === "all" ? "bg-electric text-white" : "bg-navy-800 text-slate-400"}`}>
              All
            </button>
            {subjects.map(s => (
              <button key={s.id} onClick={() => setSelectedSubject(s.id)} className={`px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap flex-shrink-0 ${selectedSubject === s.id ? "bg-electric text-white" : "bg-navy-800 text-slate-400"}`}>
                {s.name}
              </button>
            ))}
          </div>
        </div>

        {/* Tests area */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="glass rounded-2xl p-4 h-36 shimmer" />
            ))}
          </div>
        ) : tests.length === 0 ? (
          <div className="text-center py-20 text-slate-400">No tests available right now. Check back soon.</div>
        ) : (
          <>
            {selectedSubject === "all" ? (
              <div className="flex flex-col gap-4">
                {testsBySubject.map(([subjectId, { subjectName, tests: subjectTests }], groupIdx) => (
                  <div key={subjectId} className="glass rounded-2xl p-4 border border-navy-700">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-semibold text-theme-primary text-base">{subjectName}</h4>
                      <span className="text-xs text-slate-500">{subjectTests.length} tests</span>
                    </div>
                    <div className="flex flex-col gap-2">
                      {subjectTests.slice(0, 5).map((t, i) => (
                        <Link key={t.id} href={`/test/${t.id}`}>
                          <div className="flex items-center gap-3 rounded-xl px-3 py-2.5 border border-navy-600 bg-navy-800/40 hover:border-electric/30 hover:bg-navy-800/70 transition-all cursor-pointer group">
                            <div className="w-8 h-8 flex items-center justify-center rounded-lg bg-navy-700 shrink-0">
                              <BookOpen className="w-3.5 h-3.5 text-electric" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-theme-primary truncate">{t.title}</div>
                              <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                                <span>{t.totalQuestions}Q</span><span>·</span><span>{t.durationMinutes}m</span>
                                {t.year && <><span>·</span><span>{t.year}</span></>}
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-electric group-hover:translate-x-0.5 transition-all shrink-0" />
                          </div>
                        </Link>
                      ))}
                      {subjectTests.length > 5 && (
                        <button onClick={() => setSelectedSubject(subjectId)} className="flex items-center gap-1 mt-1 text-xs text-electric hover:text-blue-300 transition-colors">
                          +{subjectTests.length - 5} more in {subjectName} <ChevronRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
            ) : (
              <div className="flex flex-col gap-2">
                {(testsBySubject.find(([sid]) => sid === selectedSubject)?.[1]?.tests || []).map(t => (
                  <Link key={t.id} href={`/test/${t.id}`}>
                    <div className="flex items-center gap-3 rounded-xl px-3 py-2.5 border border-navy-600 bg-navy-800/40 hover:border-electric/30 hover:bg-navy-800/70 transition-all cursor-pointer group">
                      <div className="w-8 h-8 flex items-center justify-center rounded-lg bg-navy-700 shrink-0">
                        <BookOpen className="w-3.5 h-3.5 text-electric" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-theme-primary truncate">{t.title}</div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                          <span>{t.totalQuestions}Q</span><span>·</span><span>{t.durationMinutes}m</span>
                          {t.year && <><span>·</span><span>{t.year}</span></>}
                          <span className="capitalize ml-auto">{t.difficulty}</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-electric transition-all shrink-0" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
         )}

        {/* Inline CTA modal/message removed: free tests are accessible without signup */}

        {/* Bottom CTA banner */}
        <div className="mt-8 glass rounded-2xl p-6 bg-gradient-to-r from-electric/10 to-cyan/10 border border-electric/20">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="font-heading font-bold text-xl text-theme-primary">Ready to go deeper?</h3>
              <p className="text-slate-400 text-sm mt-1">Sign up free and unlock progress tracking, streaks, and premium test packs.</p>
            </div>
            <div className="flex gap-3">
              <Link href="/register" className="btn-primary px-5 py-3">Sign Up Free</Link>
              <Link href="/login" className="btn-ghost px-5 py-3">Login</Link>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
