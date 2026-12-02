"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Clock, ChevronLeft, ChevronRight, CheckCircle,
  BookOpen, Lock, Bookmark, X, Loader2, Zap, AlertTriangle, CloudUpload, Check
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import DashboardLayout from "@/components/layout/DashboardLayout";
import ResultCard from "@/components/test/ResultCard";
import type { Question, Test, TestResult } from "@/types";
import toast from "react-hot-toast";

type QStatus = "not_visited" | "not_answered" | "answered" | "marked" | "answered_marked";

interface QState {
  status: QStatus;
  answer: string | null;
  marked: boolean;
  timeSpent: number;
}

export default function TestPage() {
  const { id } = useParams();
  const searchParams = useSearchParams();
  const challengeId = searchParams.get("challenge"); // ← ADD THIS
  const { user, loading: authLoading, effectivePlan, getIdToken } = useAuth();
  const router = useRouter();

  // Data
  const [test, setTest] = useState<Test | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [requiredPlan, setRequiredPlan] = useState("");

  // Test state
  const [started, setStarted] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const [reviewQuestions, setReviewQuestions] = useState<Question[]>([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [qStates, setQStates] = useState<Record<number, QState>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [showPalette, setShowPalette] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showLowAnswerConfirm, setShowLowAnswerConfirm] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);
  const qStartTimeRef = useRef<number>(Date.now());

  // ── Stale-closure fix ──────────────────────────────────────────────────
  // The countdown timer and the autosave loop both live inside setInterval
  // callbacks that are created ONCE when the test starts. If they read
  // qStates/currentQ/timeLeft directly, they'd only ever see the values
  // from that first render — e.g. auto-submit-on-time-up would submit a
  // blank test even if every question was answered. Refs always hold the
  // latest value without needing the interval to be torn down and rebuilt.
  const latestRef = useRef({ qStates, currentQ, timeLeft });
  latestRef.current = { qStates, currentQ, timeLeft };

  // Load test
  useEffect(() => {
    if (authLoading) return;
    const load = async () => {
      const token = await getIdToken();
      const res = await fetch(`/api/tests/${id}?plan=${effectivePlan}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (data.locked) { setLocked(true); setRequiredPlan(data.requiredPlan || ""); setLoading(false); return; }
      if (!res.ok || !data.test) {
        toast.error(data.error || "Failed to load test");
        setLoading(false);
        return;
      }
      setTest(data.test);
      setQuestions(data.questions);
      setTimeLeft((data.test.durationMinutes || 60) * 60);
      if (data.progress && data.progress.status === "in_progress") {
        setQStates(data.progress.qStates || {});
        setTimeLeft(data.progress.timeRemaining || data.test.durationMinutes * 60);
        setCurrentQ(data.progress.currentQuestion || 0);
        setStarted(true);
        startTimeRef.current = Date.now();
      }
      setLoading(false);
    };
    load().catch(() => { toast.error("Failed to load test"); setLoading(false); });
  }, [id, authLoading, effectivePlan, getIdToken]);

  // Timer — ticks every second and calls the LATEST handleSubmit via ref,
  // never a frozen one from when the test started.
  useEffect(() => {
    if (!started || submitted) return;
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) { handleSubmitRef.current(true); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current!);
  }, [started, submitted]);

  // Low-time warnings — fire once each, at 5 minutes and 1 minute left.
  useEffect(() => {
    if (!started || submitted) return;
    if (timeLeft === 300) toast("⏳ 5 minutes left — start wrapping up!", { icon: "⚠️", duration: 4000 });
    if (timeLeft === 60) toast("🚨 1 minute left!", { icon: "⏰", duration: 4000, style: { background: "#7F1D1D", color: "#fff" } });
  }, [timeLeft, started, submitted]);

  // Auto-save progress every 30s.
  // Fixed: this used to list qStates/currentQ/timeLeft as dependencies, which
  // change every second (timeLeft ticks every second) — so the effect tore
  // down and rebuilt its interval before any single instance ever survived
  // long enough to reach the 30-second mark. It never actually fired.
  // Now the interval's own lifetime only depends on started/submitted/user,
  // and it reads the latest data from a ref instead.
  useEffect(() => {
    if (!started || submitted || !user) return;
    const save = setInterval(async () => {
      const token = await getIdToken();
      if (!token) return;
      const { qStates: qs, currentQ: cq, timeLeft: tl } = latestRef.current;
      setSaving(true);
      fetch(`/api/tests/${id}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ qStates: qs, currentQ: cq, timeRemaining: tl }),
      })
        .then(res => { if (res.ok) setLastSavedAt(Date.now()); })
        .catch(() => {})
        .finally(() => setSaving(false));
    }, 30000);
    return () => clearInterval(save);
  }, [started, submitted, user, getIdToken, id]);

  // Warn before an accidental tab close / refresh mid-test.
  useEffect(() => {
    if (!started || submitted) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [started, submitted]);

  const selectAnswer = (qNo: number, option: string) => {
    if (submitted) return;
    setQStates(prev => {
      const spent = Date.now() - qStartTimeRef.current;
      return {
        ...prev,
        [qNo]: {
          status: prev[qNo]?.marked ? "answered_marked" : "answered",
          answer: option,
          marked: prev[qNo]?.marked || false,
          timeSpent: (prev[qNo]?.timeSpent || 0) + spent,
        },
      };
    });
    qStartTimeRef.current = Date.now();
  };

  const toggleMark = (qNo: number) => {
    setQStates(prev => {
      const cur = prev[qNo];
      const newMarked = !cur?.marked;
      return {
        ...prev,
        [qNo]: {
          ...cur,
          marked: newMarked,
          status: cur?.answer
            ? (newMarked ? "answered_marked" : "answered")
            : (newMarked ? "marked" : "not_answered"),
        },
      };
    });
  };

  const goToQuestion = (n: number) => {
    const prev = qStates[questions[currentQ]?.questionNo];
    if (!prev || prev.status === "not_visited") {
      setQStates(p => ({
        ...p,
        [questions[currentQ]?.questionNo]: { ...p[questions[currentQ]?.questionNo], status: "not_answered", answer: null, marked: false, timeSpent: 0 },
      }));
    }
    setCurrentQ(n);
    setShowPalette(false);
    qStartTimeRef.current = Date.now();
  };

  // ── Submit ────────────────────────────────────────────────────────────
  // Defined ABOVE the Timer/autosave effects further down would be ideal,
  // but hooks must stay in one order every render — instead, handleSubmit
  // is exposed to those earlier effects via handleSubmitRef (see the
  // "stale-closure fix" note above the Timer effect).

  const handleSubmit = useCallback(async (autoSubmit = false, skipLowAnswerCheck = false) => {
    if (submitting || submitted) return;
    if (!autoSubmit && !skipLowAnswerCheck) {
      const answered = Object.values(qStates).filter(q => q.answer).length;
      const total = questions.length;
      if (answered < total * 0.5) {
        setShowLowAnswerConfirm(true);
        return;
      }
    }
    setShowLowAnswerConfirm(false);
    setSubmitting(true);
    clearInterval(timerRef.current!);
    const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
    const answers: Record<string, string> = {};
    questions.forEach(q => {
      const state = qStates[q.questionNo];
      if (state?.answer) answers[q.questionNo] = state.answer;
    });
    try {
      const token = await getIdToken();
      const res = await fetch(`/api/tests/${id}/submit${challengeId ? `?challenge=${challengeId}` : ""}`, {
        method: "POST",
        headers: token
          ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
          : { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, timeTaken: elapsed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submit failed");
      setResult(data.result);
      setReviewQuestions(data.reviewQuestions);
      setSubmitted(true);
    } catch {
      toast.error("Submit failed. Try again.");
    } finally {
      setSubmitting(false);
    }
  }, [qStates, questions, id, submitting, submitted, challengeId, getIdToken]);

  // Always-current ref so the timer's setInterval (created once) can call
  // the freshest version of handleSubmit instead of a frozen one.
  const handleSubmitRef = useRef(handleSubmit);
  handleSubmitRef.current = handleSubmit;

  const startTest = () => {
    setStarted(true);
    startTimeRef.current = Date.now();
    qStartTimeRef.current = Date.now();
    const init: Record<number, QState> = {};
    questions.forEach(q => { init[q.questionNo] = { status: "not_visited", answer: null, marked: false, timeSpent: 0 }; });
    setQStates(init);
  };

  // Derived
  const q = questions[currentQ];
  const qState = q ? qStates[q.questionNo] : null;
  const minutes = Math.floor(timeLeft / 60).toString().padStart(2, "0");
  const seconds = (timeLeft % 60).toString().padStart(2, "0");
  const isLowTime = timeLeft < 300;
  const answered = Object.values(qStates).filter(s => s.answer).length;
  const marked = Object.values(qStates).filter(s => s.marked).length;
  const Shell = user ? DashboardLayout : PublicTestLayout;

  if (loading || authLoading) return (
    <Shell>
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <Loader2 className="w-8 h-8 text-electric animate-spin" />
        <p className="text-slate-400">Loading test...</p>
      </div>
    </Shell>
  );

  if (locked) return (
    <Shell>
      <div className="flex flex-col items-center justify-center h-[60vh] gap-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-navy-800 flex items-center justify-center">
          <Lock className="w-8 h-8 text-electric" />
        </div>
        <h2 className="font-heading font-bold text-2xl text-white">This test requires an upgrade</h2>
        <p className="text-slate-400">Unlock with <span className="text-electric font-semibold">{requiredPlan}</span> or higher plan.</p>
        <button onClick={() => router.push("/pricing")} className="btn-primary px-8 py-3">
          View Plans →
        </button>
      </div>
    </Shell>
  );

  if (!test || questions.length === 0) return (
    <Shell>
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4 text-center">
        <BookOpen className="w-10 h-10 text-slate-500" />
        <h2 className="font-heading font-bold text-2xl text-white">This test is not ready yet</h2>
        <p className="text-slate-400">Questions have not been added for this test.</p>
      </div>
    </Shell>
  );

  if (submitted && result) {
    return (
      <Shell>
        <ResultCard
          result={result}
          questions={reviewQuestions}
          qStates={qStates}
          test={test!}
          plan={effectivePlan}
          onReview={() => { setSubmitted(false); setStarted(false); }}
          onHome={() => router.push(user ? "/dashboard" : "/")}
        />
      </Shell>
    );
  }

  if (!started) return (
    <Shell>
      <div className="max-w-2xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-3xl p-8 text-center mt-16 md:mt-0">
          <div className="w-16 h-16 rounded-2xl bg-electric/20 flex items-center justify-center mx-auto mb-6">
            <BookOpen className="w-8 h-8 text-electric" />
          </div>
          <h1 className="font-heading font-extrabold text-2xl text-white mb-2">{test?.title}</h1>
          <p className="text-slate-400 mb-8 capitalize">{test?.testType?.replace("_", " ")} · {test?.branchId} · {test?.difficulty}</p>
          <div className="grid grid-cols-3 gap-4 mb-8">
            {[
              { label: "Questions", value: test?.totalQuestions },
              { label: "Duration", value: `${test?.durationMinutes}m` },
              { label: "Difficulty", value: test?.difficulty },
            ].map(s => (
              <div key={s.label} className="glass-light rounded-xl p-4">
                <div className="font-heading font-bold text-lg text-white capitalize">{s.value}</div>
                <div className="text-slate-500 text-xs">{s.label}</div>
              </div>
            ))}
          </div>
          <div className="text-left bg-navy-800 rounded-xl p-4 mb-8 text-sm text-slate-400 space-y-1">
            <p>• Each correct answer = <span className="text-green-400">+1 mark</span></p>
            <p>• No negative marking</p>
            <p>• Timer starts when you click Start</p>
            <p>• {user ? "Progress is auto-saved every 30 seconds" : "Sample attempts show results instantly without login"}</p>
          </div>
          <button onClick={startTest} className="btn-primary w-full py-4 text-lg font-heading font-bold">
            Start Test →
          </button>
        </motion.div>
      </div>
    </Shell>
  );

  // === LIVE TEST INTERFACE ===
  return (
    <Shell>
      {/* FIX 1: tighter height calculation */}
      <div className="flex flex-col lg:flex-row gap-4 h-[calc(100vh-72px)]">

        {/* ── Main question column ── */}
        <div className="flex-1 flex flex-col min-h-0 relative pb-24 lg:pb-0">

          {/* Sticky header on mobile + reduced padding */}
          <div className={`sticky top-20 lg:top-0 z-10 glass rounded-2xl px-3 py-2 flex items-center justify-between lg:mb-3 mb-16 mt-6 flex-shrink-0 ${isLowTime ? "border-red-600/50" : ""}`}>
            <div className="flex items-center gap-2">
              {/* Mobile palette toggle */}
              <button onClick={() => setShowPalette(true)} className="lg:hidden btn-ghost py-1.5 px-3 text-xs">
                Palette
              </button>
              <span className="text-slate-400 text-sm font-medium truncate max-w-[160px] hidden sm:block">{q?.topic || test?.title}</span>
            </div>

            <div className="flex items-center gap-2">
              {/* Save status — small and unobtrusive, reassures without distracting */}
              <span className="hidden sm:flex items-center gap-1 text-[11px] text-slate-500">
                {saving ? (
                  <><CloudUpload className="w-3 h-3 animate-pulse" /> Saving…</>
                ) : lastSavedAt ? (
                  <><Check className="w-3 h-3 text-green-500" /> Saved</>
                ) : null}
              </span>

              <div className={`flex items-center gap-1.5 font-mono text-base font-bold ${isLowTime ? "text-red-400 animate-pulse" : "text-white"}`}>
                <Clock className="w-4 h-4" />
                {minutes}:{seconds}
              </div>
            </div>

            <button
              onClick={() => handleSubmit(false)}
              disabled={submitting}
              className={`btn-danger py-1.5 px-3 text-xs flex items-center gap-1.5 ${submitting ? "opacity-50" : ""}`}
            >
              {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
              Submit
            </button>
          </div>

          {/* Scrollable question area */}
          <div className="flex-1 overflow-y-auto">
            <AnimatePresence mode="wait">
              {/* FIX 3: reduced padding on question card */}
              <motion.div
                key={currentQ}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.15 }}
                className="glass rounded-2xl p-4"
              >
                {/* Q number + mark — FIX 8: hide label text on mobile */}
                <div className="flex items-center justify-between mb-3">
                  <span className="text-electric font-semibold text-sm">Q {currentQ + 1} / {questions.length}</span>
                  <button
                    onClick={() => toggleMark(q?.questionNo)}
                    className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${qState?.marked ? "bg-purple-900/40 text-purple-300 border border-purple-700" : "text-slate-500 hover:text-purple-400"
                      }`}
                  >
                    <Bookmark className="w-4 h-4" />
                    <span className="hidden sm:inline">{qState?.marked ? "Marked" : "Mark for review"}</span>
                  </button>
                </div>

                {/* FIX 3: question text text-base instead of text-lg */}
                <p className="text-white text-base leading-relaxed mb-2">{q?.questionText}</p>
                {q?.imageUrl && (
                  <img src={q.imageUrl} alt="Question diagram" className="max-h-48 rounded-xl mb-4 border border-navy-700" />
                )}

                {/* FIX 3: tighter options spacing and padding */}
                <div className="space-y-2 mt-4">
                  {(["A", "B", "C", "D"] as const).map(opt => {
                    const text = q?.[`option${opt}` as keyof Question] as string;
                    const isSelected = qState?.answer === opt;
                    return (
                      <button
                        key={opt}
                        onClick={() => selectAnswer(q?.questionNo, opt)}
                        className={`test-option w-full text-left flex items-start gap-3 p-3 rounded-xl border ${isSelected
                            ? "selected border-electric bg-electric/15"
                            : "border-navy-700 bg-navy-800/50 hover:border-electric/40"
                          }`}
                      >
                        {/* FIX 3: smaller option letter box */}
                        <span className={`flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${isSelected ? "bg-electric text-white" : "bg-navy-700 text-slate-400"
                          }`}>
                          {opt}
                        </span>
                        <span className="text-white text-sm lg:text-base leading-relaxed pt-0.5">{text}</span>
                      </button>
                    );
                  })}
                </div>

                {qState?.answer && (
                  <button
                    onClick={() => setQStates(p => ({ ...p, [q.questionNo]: { ...p[q.questionNo], answer: null, status: "not_answered" } }))}
                    className="mt-2 text-xs text-slate-500 hover:text-red-400 flex items-center gap-1 transition-colors"
                  >
                    <X className="w-3 h-3" /> Clear selection
                  </button>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Fixed bottom nav bar on mobile (dock nav is hidden on /test/* routes so this
              now owns the bottom edge cleanly), static on desktop */}
          <div
            className="fixed bottom-0 inset-x-0 lg:-translate-y-10 lg:static bg-navy-950/95 lg:bg-transparent backdrop-blur lg:backdrop-blur-none border-t border-navy-800 lg:border-0 px-4 py-3 lg:py-0 lg:mt-2 flex items-center justify-between flex-shrink-0 z-20"
            style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
          >
            <button
              onClick={() => goToQuestion(Math.max(0, currentQ - 1))}
              disabled={currentQ === 0}
              className="btn-ghost !py-2.5 !px-4 text-sm flex items-center gap-2 disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <span className="text-slate-500 text-xs">{answered}/{questions.length} answered</span>
            <button
              onClick={() => goToQuestion(Math.min(questions.length - 1, currentQ + 1))}
              disabled={currentQ === questions.length - 1}
              className="btn-primary !py-2.5 !px-4 text-sm flex items-center gap-2 disabled:opacity-30"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ── Low-answer submit confirmation — replaces the old native confirm() dialog,
             which looked jarring against the rest of the app's custom dark UI ── */}
        <AnimatePresence>
          {showLowAnswerConfirm && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[60] flex items-center justify-center p-4"
            >
              <div className="absolute inset-0 bg-navy-950/80" onClick={() => setShowLowAnswerConfirm(false)} />
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="relative glass rounded-2xl p-6 max-w-sm w-full text-center"
              >
                <div className="w-12 h-12 rounded-2xl bg-amber-900/40 border border-amber-700/50 flex items-center justify-center mx-auto mb-4">
                  <AlertTriangle className="w-6 h-6 text-amber-400" />
                </div>
                <h3 className="font-heading font-bold text-white text-lg mb-2">
                  Only {answered}/{questions.length} answered
                </h3>
                <p className="text-slate-400 text-sm mb-6">
                  You still have unanswered questions. Submit anyway, or go back and finish up?
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowLowAnswerConfirm(false)}
                    className="btn-ghost flex-1 py-2.5 text-sm"
                  >
                    Keep going
                  </button>
                  <button
                    onClick={() => handleSubmit(false, true)}
                    disabled={submitting}
                    className="btn-danger flex-1 py-2.5 text-sm flex items-center justify-center gap-2"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    Submit anyway
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── DESKTOP Palette sidebar — always visible on lg+ ── */}
        {/* FIX 4+5: split into desktop-always and mobile-overlay */}
        <div className="hidden lg:flex lg:w-64 flex-shrink-0">
          <PalettePanel
            questions={questions}
            qStates={qStates}
            currentQ={currentQ}
            answered={answered}
            marked={marked}
            submitting={submitting}
            goToQuestion={goToQuestion}
            handleSubmit={handleSubmit}
            onClose={() => { }}
            isMobile={false}
          />
        </div>

        {/* ── MOBILE Palette overlay — only when showPalette is true ── */}
        <AnimatePresence>
          {showPalette && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="lg:hidden fixed inset-0 z-50 flex items-end"
            >
              <div className="absolute inset-0 bg-navy-950/80" onClick={() => setShowPalette(false)} />
              <motion.div
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 300 }}
                className="relative w-full max-h-[80vh] overflow-y-auto glass rounded-t-2xl p-4"
              >
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-heading font-semibold text-white text-sm">Question Palette</h3>
                  <button onClick={() => setShowPalette(false)} className="text-slate-500 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <PalettePanel
                  questions={questions}
                  qStates={qStates}
                  currentQ={currentQ}
                  answered={answered}
                  marked={marked}
                  submitting={submitting}
                  goToQuestion={goToQuestion}
                  handleSubmit={handleSubmit}
                  onClose={() => setShowPalette(false)}
                  isMobile={true}
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </Shell>
  );
}

// ── Extracted palette panel used in both desktop sidebar and mobile overlay ──
function PalettePanel({
  questions, qStates, currentQ, answered, marked, submitting,
  goToQuestion, handleSubmit, onClose, isMobile,
}: {
  questions: Question[];
  qStates: Record<number, QState>;
  currentQ: number;
  answered: number;
  marked: number;
  submitting: boolean;
  goToQuestion: (n: number) => void;
  handleSubmit: (auto: boolean) => void;
  onClose: () => void;
  isMobile: boolean;
}) {
  return (
    <div className="glass rounded-2xl p-4 w-full overflow-y-auto">
      {!isMobile && (
        <h3 className="font-heading font-semibold text-white text-sm mb-4">Question Palette</h3>
      )}

      {/* Legend */}
      <div className="grid grid-cols-2 gap-1.5 mb-4 text-xs">
        {[
          { label: "Not visited", cls: "bg-navy-700 border border-navy-600" },
          { label: "Not answered", cls: "bg-red-900/50 border border-red-700" },
          { label: "Answered", cls: "bg-green-900/50 border border-green-700" },
          { label: "Marked", cls: "bg-purple-900/50 border border-purple-700" },
        ].map(l => (
          <div key={l.label} className="flex items-center gap-1.5 text-slate-500">
            <div className={`w-4 h-4 rounded ${l.cls}`} />
            {l.label}
          </div>
        ))}
      </div>

      {/* FIX 4: smaller palette buttons w-9 h-9 */}
      <div className="grid grid-cols-5 gap-1.5 mb-4">
        {questions.map((qq, i) => {
          const s = qStates[qq.questionNo];
          const isCurrent = i === currentQ;
          let cls = "bg-navy-700 border-navy-600 text-slate-400";
          if (s?.answer && s?.marked) cls = "bg-purple-900/60 border-purple-600 text-purple-300";
          else if (s?.answer) cls = "bg-green-900/50 border-green-700 text-green-300";
          else if (s?.marked) cls = "bg-purple-900/40 border-purple-700 text-purple-400";
          else if (s?.status === "not_answered") cls = "bg-red-900/40 border-red-700 text-red-300";
          if (isCurrent) cls = "bg-electric border-electric text-white ring-2 ring-electric/30";
          return (
            <button
              key={qq.id}
              onClick={() => { goToQuestion(i); onClose(); }}
              className={`w-9 h-9 rounded-lg border text-xs font-semibold transition-all ${cls}`}
            >
              {i + 1}
            </button>
          );
        })}
      </div>

      {/* Summary */}
      <div className="space-y-1.5 text-xs text-slate-400 border-t border-navy-700 pt-3">
        <div className="flex justify-between"><span>Answered:</span><span className="text-green-400 font-semibold">{answered}</span></div>
        <div className="flex justify-between"><span>Marked:</span><span className="text-purple-400 font-semibold">{marked}</span></div>
        <div className="flex justify-between"><span>Not attempted:</span><span className="text-red-400 font-semibold">{questions.length - answered}</span></div>
      </div>

      <button
        onClick={() => handleSubmit(false)}
        disabled={submitting}
        className="btn-danger w-full mt-4 py-3 text-sm font-semibold flex items-center justify-center gap-2"
      >
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
        Submit Test
      </button>
    </div>
  );
}

function PublicTestLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-navy-950 bg-grid">
<header className="fixed top-0 left-0 right-0 z-40 w-full glass border-b border-electric/10" >    
    <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 group shrink-0">
            <div className="w-7 h-7 rounded-xl bg-violet-brand/15 border border-violet-brand/30 flex items-center justify-center">
              <span className="font-display font-bold text-violet-brand text-sm leading-none">jk</span>
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-display font-bold text-cream-100 text-base tracking-tight">JustKnown</span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/login" className="text-slate-300 hover:text-white text-sm font-medium transition-colors">Login</Link>
            <Link href="/register" className="btn-primary py-2 px-5 text-sm">Sign Up Free</Link>
          </div>
        </div>
      </header>
      <main className=" pt-20 lg p-4 lg:p-6 xl:p-8 max-w-7xl mx-auto">
        {children}
      </main>
    </div>
  );
}
