"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { BookOpen, CheckCircle, ChevronRight, Clock, ExternalLink, Lock, XCircle } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";

type Detail = {
  path: { id: number; title: string; summary: string | null; estMinutes: number; version: number; minQuizPercent: number; bodyHtml: string; keyPoints: string[]; video: { url: string; title: string | null; channel: string | null; minutes: number | null; language: string | null } | null; isFreePreview: boolean };
  chapter: { id: number; name: string; subject: { id: number; name: string }; topicsTotal: number; topicsCompleted: number; completed: boolean };
  topic: { id: number; name: string } | null;
  siblings: Array<{ pathId: number; title: string; status: string; position: number }>;
  next: { pathId: number; title: string } | null;
  quiz: { count: number; attempts: number; bestScore: number | null; bestTotal: number | null };
  progress: { completed: boolean; completedAt: string | null };
  links: { moreTests: string };
};

type QuizQuestion = { id: number; position: number; text: string; options: Record<"A" | "B" | "C" | "D", string> };
type QuizResult = { score: number; total: number; results: Array<{ questionId: number; chosen: string | null; correct: boolean; correctOption: string; solution: string | null }>; best: { score: number; total: number } };
type CompletionResult = { completed: boolean; chapter: { id: number; topicsTotal: number; topicsCompleted: number; completed: boolean }; next: { pathId: number; title: string } | null };

export default function LearningPathDetailPage() {
  const params = useParams<{ pathId: string }>();
  const router = useRouter();
  const pathId = params.pathId;
  const { user, effectivePlan, platformConfig, loading: authLoading } = useAuth();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, "A" | "B" | "C" | "D">>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [completion, setCompletion] = useState<CompletionResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const [notice, setNotice] = useState("");
  const hasAccess = effectivePlan === "plus" || effectivePlan === "pro";
  const featureOn = platformConfig?.features?.learning_paths === true;

  useEffect(() => {
    if (!authLoading && (!user || !hasAccess || !featureOn)) router.replace("/dashboard");
  }, [authLoading, user, hasAccess, featureOn, router]);

  const loadDetail = useCallback(async () => {
    if (!user || !pathId) return;
    setLoading(true);
    setError("");
    setExpired(false);
    try {
      const token = await user.getIdToken();
      if (!token) throw new Error("Please sign in again.");
      const response = await fetch(`/api/learning-paths/${encodeURIComponent(pathId)}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 403 && data.code === "plus_required") setExpired(true);
        throw new Error(response.status === 404 ? "This learning path is not available." : data.error || "Learning path could not be loaded.");
      }
      setDetail(data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Learning path could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [user?.uid, pathId]);

  useEffect(() => {
    if (!authLoading && user && hasAccess && featureOn) void loadDetail();
  }, [authLoading, user?.uid, hasAccess, featureOn, loadDetail]);

  const startQuiz = async () => {
    if (!user || !detail) return;
    setBusy(true);
    setNotice("");
    try {
      const token = await user.getIdToken();
      const response = await fetch(`/api/learning-paths/${detail.path.id}/quiz/start`, {
        method: "POST", headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 403 && data.code === "plus_required") setExpired(true);
        setNotice(data.error || "Quiz could not be started. Try again.");
        return;
      }
      setAttemptId(data.attemptId);
      setQuestions(data.questions ?? []);
      setAnswers({});
      setResult(null);
      setCompletion(null);
    } catch {
      setNotice("Network problem. Try starting the quiz again.");
    } finally {
      setBusy(false);
    }
  };

  const submitQuiz = async () => {
    if (!user || !detail || !attemptId || Object.keys(answers).length === 0) return;
    setBusy(true);
    setNotice("");
    try {
      const token = await user.getIdToken();
      const response = await fetch(`/api/learning-paths/${detail.path.id}/quiz/submit`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId, answers }), cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 403 && data.code === "plus_required") setExpired(true);
        setNotice(data.error || "Answers could not be submitted. Try again.");
        return;
      }
      setResult(data);
      setAttemptId(null);
      setDetail((current) => current ? { ...current, quiz: { ...current.quiz, attempts: current.quiz.attempts + 1, bestScore: data.best.score, bestTotal: data.best.total } } : current);
    } catch {
      setNotice("Network problem. Your answers were not submitted. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const bestScore = result?.best.score ?? detail?.quiz.bestScore ?? null;
  const bestTotal = result?.best.total ?? detail?.quiz.bestTotal ?? null;
  const quizQualified = !!detail && detail.quiz.attempts > 0 && bestScore !== null && bestTotal !== null && bestTotal > 0 && bestScore * 100 >= detail.path.minQuizPercent * bestTotal;

  const completePath = async () => {
    if (!user || !detail || !quizQualified) return;
    setBusy(true);
    setNotice("");
    try {
      const token = await user.getIdToken();
      const response = await fetch(`/api/learning-paths/${detail.path.id}/complete`, {
        method: "POST", headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 403 && data.code === "plus_required") setExpired(true);
        setNotice(data.error || "Progress could not be synced. Try again.");
        return;
      }
      setCompletion(data);
      setNotice(data.chapter.completed ? "Topic completed. This chapter is now marked in your Syllabus." : "Topic completed.");
      await loadDetail();
    } catch {
      setNotice("Network problem. Try completing this topic again.");
    } finally {
      setBusy(false);
    }
  };

  if (authLoading || !user || !hasAccess || !featureOn) return <div className="min-h-screen bg-navy-950 bg-grid" />;

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto pb-24 lg:pb-6">
        {expired ? (
          <div className="glass rounded-2xl p-6 md:p-8 text-center max-w-xl mx-auto mt-10">
            <LockIcon />
            <h1 className="font-heading font-bold text-xl text-white mt-3">Your Plus access has ended</h1>
            <p className="text-sm text-slate-400 mt-2">Your learning progress is saved. Get Plus to continue this path.</p>
            <div className="mt-5 flex justify-center gap-3">
              <Link href="/pricing" className="btn-primary px-4 py-2 text-sm">Get Plus</Link>
              <Link href="/dashboard" className="btn-ghost px-4 py-2 text-sm">Dashboard</Link>
            </div>
          </div>
        ) : loading ? (
          <div className="space-y-4">{[0, 1, 2].map((item) => <div key={item} className="glass rounded-2xl h-32 shimmer" />)}</div>
        ) : error || !detail ? (
          <div className="glass rounded-2xl p-6 text-center">
            <p className="text-slate-300 mb-3">{error || "Learning path could not be loaded."}</p>
            <button onClick={() => void loadDetail()} className="btn-primary px-4 py-2 text-sm">Retry</button>
            <Link href="/learning-paths" className="block mt-3 text-sm text-electric">Back to Learning Paths</Link>
          </div>
        ) : (
          <>
            <nav className="flex items-center gap-1 text-xs text-slate-500 mb-4 flex-wrap">
              <Link href="/learning-paths" className="hover:text-white">Learning Paths</Link><ChevronRight className="w-3 h-3" />
              <span>{detail.chapter.subject.name}</span><ChevronRight className="w-3 h-3" />
              <span>{detail.chapter.name}</span>
              {detail.topic && <><ChevronRight className="w-3 h-3" /><span>{detail.topic.name}</span></>}
            </nav>

            <header className="glass rounded-2xl p-5 md:p-6 mb-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h1 className="font-heading font-bold text-2xl text-white">{detail.path.title}</h1>
                  {detail.path.summary && <p className="text-sm text-slate-400 mt-2">{detail.path.summary}</p>}
                </div>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500 shrink-0"><Clock className="w-3.5 h-3.5" />{detail.path.estMinutes} min</span>
              </div>
              <p className="text-xs text-slate-500 mt-4">{completion?.chapter.topicsCompleted ?? detail.chapter.topicsCompleted} of {detail.chapter.topicsTotal} topics completed in {detail.chapter.name}</p>
              {detail.siblings.length > 1 && (
                <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                  {detail.siblings.map((sibling) => (
                    <Link key={sibling.pathId} href={`/learning-paths/${sibling.pathId}`} className={`shrink-0 rounded-lg border px-3 py-2 text-xs ${sibling.pathId === detail.path.id ? "border-electric/40 text-white" : "border-navy-700 text-slate-400"}`}>
                      {sibling.title}<span className="ml-2 text-slate-500">{sibling.status.replace("_", " ")}</span>
                    </Link>
                  ))}
                </div>
              )}
            </header>

            <section className="glass rounded-2xl p-5 md:p-6 mb-4">
              <h2 className="font-heading font-semibold text-white text-lg mb-3">Explanation</h2>
              <div className="text-slate-300 leading-relaxed [&_h1]:text-white [&_h2]:text-white [&_h3]:text-white [&_a]:text-electric [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5" dangerouslySetInnerHTML={{ __html: detail.path.bodyHtml }} />
              {detail.path.keyPoints.length > 0 && (
                <div className="mt-6 border-t border-navy-700 pt-4">
                  <h3 className="font-semibold text-white mb-2">Key points</h3>
                  <ul className="space-y-2">{detail.path.keyPoints.map((point, index) => <li key={`${index}-${point}`} className="flex gap-2 text-sm text-slate-300"><CheckCircle className="w-4 h-4 text-electric shrink-0 mt-0.5" />{point}</li>)}</ul>
                </div>
              )}
              {detail.path.video && (
                <a href={detail.path.video.url} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 btn-ghost px-4 py-2.5 text-sm">
                  <ExternalLink className="w-4 h-4" />Watch on YouTube: {detail.path.video.title || "Open video"}
                  {detail.path.video.channel && <span className="text-slate-500">· {detail.path.video.channel}</span>}
                  {detail.path.video.minutes && <span className="text-slate-500">· {detail.path.video.minutes} min</span>}
                </a>
              )}
            </section>

            <section className="glass rounded-2xl p-5 md:p-6 mb-4" aria-labelledby="quiz-heading">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div><h2 id="quiz-heading" className="font-heading font-semibold text-white text-lg">Check yourself</h2><p className="text-xs text-slate-500 mt-1">{detail.quiz.count} questions · {detail.quiz.attempts} attempts</p></div>
                {bestScore !== null && bestTotal !== null && <span className="text-xs text-slate-300">Best: {bestScore}/{bestTotal}</span>}
              </div>
              {!attemptId && !result ? (
                <button onClick={() => void startQuiz()} disabled={busy || detail.quiz.count < 3} className="btn-primary px-4 py-2.5 text-sm disabled:opacity-50">
                  {detail.quiz.count < 3 ? "Quiz coming soon" : `Start quick quiz (${detail.quiz.count} questions)`}
                </button>
              ) : null}
              {questions.length > 0 && !result && (
                <div className="space-y-5">
                  {questions.map((question, index) => (
                    <fieldset key={question.id} className="border-t border-navy-700 pt-4">
                      <legend className="text-sm font-medium text-white">{index + 1}. {question.text}</legend>
                      <div className="grid gap-2 mt-3">
                        {(["A", "B", "C", "D"] as const).map((choice) => (
                          <label key={choice} className={`flex items-start gap-2 rounded-lg border border-navy-700 px-3 py-2.5 text-sm text-slate-300 cursor-pointer ${answers[String(question.id)] === choice ? "bg-electric/10" : "bg-navy-800/30"}`}>
                            <input type="radio" name={`question-${question.id}`} value={choice} checked={answers[String(question.id)] === choice} onChange={() => setAnswers((current) => ({ ...current, [String(question.id)]: choice }))} className="mt-1 accent-electric" />
                            <span className="font-semibold">{choice}.</span><span>{question.options[choice]}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ))}
                  <button onClick={() => void submitQuiz()} disabled={busy || Object.keys(answers).length === 0} className="btn-primary px-4 py-2.5 text-sm disabled:opacity-50">{busy ? "Submitting…" : "Submit answers"}</button>
                </div>
              )}
              {result && (
                <div>
                  <p className="font-heading font-bold text-white mb-4">Score: {result.score}/{result.total}</p>
                  <div className="space-y-3">
                    {result.results.map((answer, index) => (
                      <div key={answer.questionId} className="rounded-xl border border-navy-700 p-3">
                        <p className="flex items-center gap-2 text-sm text-white">{answer.correct ? <CheckCircle className="w-4 h-4 text-green-400" /> : <XCircle className="w-4 h-4 text-red-400" />}{index + 1}. {questions.find((question) => question.id === answer.questionId)?.text}</p>
                        <p className="text-xs text-slate-400 mt-2">Your answer: {answer.chosen ?? "Not answered"} · Correct: {answer.correctOption}</p>
                        {answer.solution && <p className="text-sm text-slate-300 mt-2">{answer.solution}</p>}
                      </div>
                    ))}
                  </div>
                  <button onClick={() => void startQuiz()} disabled={busy} className="btn-ghost px-4 py-2 text-sm mt-4">Try again</button>
                </div>
              )}
            </section>

            {notice && <p role="status" className="text-sm text-slate-300 mb-3">{notice}</p>}
            <div className="sticky bottom-0 z-20 glass rounded-2xl border border-navy-700 p-3 flex items-center gap-3">
              <button onClick={() => void completePath()} disabled={busy || !quizQualified} className="btn-primary px-4 py-2.5 text-sm disabled:opacity-50">
                {detail.chapter.topicsTotal === 1 ? "Complete" : "Complete topic"}
              </button>
              {!quizQualified && <span className="hidden sm:inline text-xs text-slate-500">Submit the quiz first.</span>}
              <Link href={detail.links.moreTests} className="btn-ghost px-3 py-2.5 text-sm ml-auto">More tests</Link>
              {(completion?.next ?? detail.next) && <Link href={`/learning-paths/${(completion?.next ?? detail.next)!.pathId}`} className="inline-flex items-center gap-1 text-sm text-electric">Next topic<ChevronRight className="w-4 h-4" /></Link>}
              {detail.progress.completed && <span className="sr-only">Topic completed</span>}
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

function LockIcon() {
  return <Lock className="w-8 h-8 text-slate-500 mx-auto" />;
}
