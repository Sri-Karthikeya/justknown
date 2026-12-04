"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, CheckCircle, ChevronRight, Clock, Lock } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";

type PathSummary = {
  pathId: number;
  topicId: number | null;
  title: string;
  position: number;
  estMinutes: number;
  quizCount: number;
  isFreePreview: boolean;
  locked: boolean;
  status: "completed" | "in_progress" | "not_started";
};

type ChapterSummary = {
  chapterId: number;
  chapterName: string;
  chapterNo: number | null;
  topicsTotal: number;
  topicsCompleted: number;
  completed: boolean;
  paths: PathSummary[];
};

type SubjectSummary = { id: number; name: string; chapters: ChapterSummary[] };

export default function LearningPathsPage() {
  const router = useRouter();
  const { user, userData, effectivePlan, platformConfig, loading: authLoading, getIdToken } = useAuth();
  const [subjects, setSubjects] = useState<SubjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const branch = userData?.profile?.branch;
  const hasAccess = effectivePlan === "plus" || effectivePlan === "pro";
  const featureOn = platformConfig?.features?.learning_paths === true;

  useEffect(() => {
    if (authLoading) return;
    if (!user || !hasAccess || !featureOn) router.replace("/dashboard");
  }, [authLoading, user, hasAccess, featureOn, router]);

  const loadPaths = async () => {
    if (!user || !branch) { setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Please sign in again.");
      const response = await fetch(`/api/learning-paths?branch=${encodeURIComponent(branch)}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
      });
      if (!response.ok) throw new Error("Learning paths could not be loaded. Try again.");
      const data = await response.json();
      setSubjects(data.subjects ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Learning paths could not be loaded. Try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && user && hasAccess && featureOn) void loadPaths();
  }, [authLoading, user?.uid, branch, hasAccess, featureOn]);

  if (authLoading || !user || !hasAccess || !featureOn) return <div className="min-h-screen bg-navy-950 bg-grid" />;

  const chapterCount = subjects.reduce((sum, subject) => sum + subject.chapters.length, 0);
  const completedChapters = subjects.reduce((sum, subject) => sum + subject.chapters.filter((chapter) => chapter.completed).length, 0);

  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto">
        <div className="mb-6">
          <h1 className="font-heading font-bold text-2xl text-white">Learning Paths</h1>
          <p className="text-sm text-slate-500 mt-1">Follow each chapter topic by topic and track your progress.</p>
        </div>
        {loading ? (
          <div className="space-y-4">{[0, 1, 2].map((item) => <div key={item} className="glass rounded-2xl h-36 shimmer" />)}</div>
        ) : error ? (
          <div className="glass rounded-2xl p-6 text-center">
            <p className="text-slate-300 mb-3">{error}</p>
            <button onClick={() => void loadPaths()} className="btn-primary px-4 py-2 text-sm">Retry</button>
          </div>
        ) : subjects.length === 0 ? (
          <div className="glass rounded-2xl p-8 text-center">
            <BookOpen className="w-8 h-8 text-slate-500 mx-auto mb-3" />
            <p className="text-slate-300">New learning paths are coming soon.</p>
          </div>
        ) : (
          <>
            <div className="glass rounded-2xl p-4 mb-5">
              <p className="text-sm text-slate-300">{completedChapters} of {chapterCount} chapters completed</p>
              <div className="mt-2 h-2 rounded-full bg-navy-800 overflow-hidden">
                <div className="h-full rounded-full bg-electric" style={{ width: `${chapterCount ? (completedChapters / chapterCount) * 100 : 0}%` }} />
              </div>
            </div>
            <div className="space-y-6">
              {subjects.map((subject) => (
                <section key={subject.id}>
                  <h2 className="font-heading font-bold text-lg text-white mb-3">{subject.name}</h2>
                  <div className="space-y-3">
                    {subject.chapters.map((chapter) => (
                      <div key={chapter.chapterId} className="glass rounded-2xl p-4 border border-navy-700">
                        <div className="flex items-center justify-between gap-3 mb-3">
                          <div className="min-w-0">
                            <h3 className="font-semibold text-white truncate">{chapter.chapterNo ? `Chapter ${chapter.chapterNo}: ` : ""}{chapter.chapterName}</h3>
                            <p className="text-xs text-slate-500 mt-1">{chapter.topicsCompleted} of {chapter.topicsTotal} topics</p>
                          </div>
                          {chapter.completed && <span className="inline-flex items-center gap-1 text-xs text-slate-300"><CheckCircle className="w-4 h-4" />Completed</span>}
                        </div>
                        <div className="space-y-2">
                          {chapter.paths.map((path) => (
                            <Link key={path.pathId} href={path.locked ? "/pricing" : `/learning-paths/${path.pathId}`} className="flex items-center gap-3 rounded-xl border border-navy-700 bg-navy-800/40 px-3 py-3 min-h-11 hover:border-electric/30">
                              {path.locked ? <Lock className="w-4 h-4 text-slate-500" /> : <BookOpen className="w-4 h-4 text-electric" />}
                              <span className="flex-1 min-w-0 text-sm text-slate-200 truncate">{path.title}</span>
                              <span className="hidden sm:inline text-xs text-slate-500">{path.estMinutes} min</span>
                              <span className="text-xs text-slate-500 capitalize">{path.status.replace("_", " ")}</span>
                              <Clock className="w-3.5 h-3.5 text-slate-600" />
                              <ChevronRight className="w-4 h-4 text-slate-600" />
                            </Link>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
