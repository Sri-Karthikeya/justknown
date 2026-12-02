"use client";
import { useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Trophy, Target, Clock, CheckCircle, XCircle, MinusCircle,
  Share2, RotateCcw, Home, ChevronDown, ChevronUp, BookOpen,
  TrendingUp, AlertTriangle
} from "lucide-react";
import type { TestResult, Question, Test } from "@/types";
import { canAccessPlan } from "@/types";
import toast from "react-hot-toast";

interface Props {
  result: TestResult;
  questions: Question[];
  qStates: Record<number, { answer: string | null; marked: boolean }>;
  test: Test;
  plan: string;
  onReview: () => void;
  onHome: () => void;
}

export default function ResultCard({ result, questions, qStates, test, plan, onReview, onHome }: Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [showSolutions, setShowSolutions] = useState(false);
  const [expandedQ, setExpandedQ] = useState<number | null>(null);

  const hasSolutions = canAccessPlan(plan as any, "plus" as any);
  const accuracy = result.accuracy;
  const scorePercent = Math.round((result.correct / result.totalQuestions) * 100);
  const mins = Math.floor(result.timeTaken / 60);
  const secs = result.timeTaken % 60;

  const gradeColor = scorePercent >= 80 ? "text-green-400" : scorePercent >= 60 ? "text-yellow-400" : scorePercent >= 40 ? "text-orange-400" : "text-red-400";
  const gradeLabel = scorePercent >= 80 ? "Excellent! 🎉" : scorePercent >= 60 ? "Good Job! 👍" : scorePercent >= 40 ? "Keep Practicing 📚" : "Need More Effort 💪";

  const handleShare = async () => {
    const text = `I scored ${scorePercent}% on "${test.title}" on JustKnown ECET 2027!\n\n✅ Correct: ${result.correct}\n❌ Wrong: ${result.incorrect}\n⏱️ Time: ${mins}m ${secs}s\n\nJoin JustKnown and beat my score! 🔥\njustknown.vercel.app`;
    try {
      if (navigator.share) { await navigator.share({ text }); }
      else { await navigator.clipboard.writeText(text); toast.success("Result copied! Share it on WhatsApp 🚀"); }
    } catch {}
  };

  return (
    <div className="max-w-3xl mx-auto">
      {/* Score Card */}
      <motion.div ref={cardRef} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="glass rounded-3xl p-8 mb-6 text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-electric/5 to-cyan/5 pointer-events-none" />
        {scorePercent >= 80 && (
          <div className="absolute top-4 right-4 text-4xl animate-bounce-in">🏆</div>
        )}

        <div className={`font-heading font-extrabold text-6xl mb-2 ${gradeColor}`}>
          {scorePercent}%
        </div>
        <p className="text-white font-semibold text-lg mb-1">{gradeLabel}</p>
        <p className="text-slate-400 text-sm mb-8">{test.title}</p>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          {[
            { icon: CheckCircle, label: "Correct", value: result.correct, color: "text-green-400" },
            { icon: XCircle, label: "Wrong", value: result.incorrect, color: "text-red-400" },
            { icon: MinusCircle, label: "Skipped", value: result.unattempted, color: "text-slate-400" },
            { icon: Clock, label: "Time", value: `${mins}m ${secs}s`, color: "text-electric" },
          ].map(s => (
            <div key={s.label} className="glass-light rounded-xl p-3">
              <s.icon className={`w-5 h-5 ${s.color} mx-auto mb-1.5`} />
              <div className={`font-heading font-bold text-xl ${s.color}`}>{s.value}</div>
              <div className="text-slate-500 text-xs">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Progress bar */}
        <div className="h-3 bg-navy-800 rounded-full overflow-hidden mb-6">
          <motion.div
            className={`h-full rounded-full ${scorePercent >= 70 ? "bg-gradient-to-r from-green-500 to-emerald-400" : scorePercent >= 50 ? "bg-gradient-to-r from-yellow-500 to-orange-400" : "bg-gradient-to-r from-red-500 to-orange-500"}`}
            initial={{ width: 0 }}
            animate={{ width: `${scorePercent}%` }}
            transition={{ duration: 1, delay: 0.3 }}
          />
        </div>

        {/* Subject-wise */}
        {result.subjectWise && Object.keys(result.subjectWise).length > 0 && (
          <div className="text-left">
            <p className="text-slate-400 text-sm mb-3 font-semibold">Subject-wise Performance</p>
            {Object.entries(result.subjectWise).map(([sub, data]) => {
              const pct = Math.round((data.correct / data.total) * 100);
              return (
                <div key={sub} className="mb-2">
                  <div className="flex justify-between text-xs text-slate-400 mb-1">
                    <span>{sub}</span>
                    <span className={pct >= 70 ? "text-green-400" : pct >= 50 ? "text-yellow-400" : "text-red-400"}>
                      {data.correct}/{data.total} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 bg-navy-800 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${pct >= 70 ? "bg-green-500" : pct >= 50 ? "bg-yellow-500" : "bg-red-500"}`}
                      style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Action buttons */}
        <div className="flex flex-wrap gap-3 justify-center mt-6">
          <button onClick={handleShare} className="btn-ghost flex items-center gap-2 py-2.5 px-5 text-sm">
            <Share2 className="w-4 h-4" /> Share Result
          </button>
          <button onClick={onHome} className="btn-ghost flex items-center gap-2 py-2.5 px-5 text-sm">
            <Home className="w-4 h-4" /> Dashboard
          </button>
        </div>
      </motion.div>

      {/* Solutions / Review */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
        className="glass rounded-2xl overflow-hidden">
        <button
          onClick={() => setShowSolutions(!showSolutions)}
          className="w-full flex items-center justify-between px-6 py-4 hover:bg-navy-800/40 transition-colors"
        >
          <span className="font-heading font-semibold text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-electric" />
            Review Answers {hasSolutions ? "& Solutions" : ""}
          </span>
          {showSolutions ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
        </button>

        {showSolutions && (
          <div className="px-6 pb-6 space-y-4">
            {!hasSolutions && (
              <div className="flex items-center gap-3 bg-electric/10 border border-electric/20 rounded-xl px-4 py-3 text-sm text-electric-light mb-4">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                Upgrade to Plus or higher to see detailed solutions.
              </div>
            )}

            {questions.map((q, i) => {
              const userAnswer = qStates[q.questionNo]?.answer;
              const isCorrect = userAnswer === q.correctOption;
              const isWrong = userAnswer && !isCorrect;
              const expanded = expandedQ === q.questionNo;

              return (
                <div key={q.id} className={`rounded-xl border overflow-hidden ${
                  isCorrect ? "border-green-700/40" : isWrong ? "border-red-700/40" : "border-navy-700"
                }`}>
                  <button
                    onClick={() => setExpandedQ(expanded ? null : q.questionNo)}
                    className="w-full flex items-start gap-3 p-4 text-left hover:bg-navy-800/30 transition-colors"
                  >
                    <span className={`flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${
                      isCorrect ? "bg-green-900/60 text-green-400" : isWrong ? "bg-red-900/60 text-red-400" : "bg-navy-700 text-slate-400"
                    }`}>
                      {isCorrect ? "✓" : isWrong ? "✗" : i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-sm leading-snug line-clamp-2">{q.questionText}</p>
                      {!expanded && (
                        <p className="text-xs text-slate-500 mt-1">
                          Your: <span className={isCorrect ? "text-green-400" : "text-red-400"}>{userAnswer || "—"}</span>
                          {" · "}Correct: <span className="text-green-400">{q.correctOption}</span>
                        </p>
                      )}
                    </div>
                    {expanded ? <ChevronUp className="w-4 h-4 text-slate-500 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-500 flex-shrink-0" />}
                  </button>

                  {expanded && (
                    <div className="px-4 pb-4 border-t border-navy-700/50">
                      <p className="text-white text-sm leading-relaxed mb-4 pt-3">{q.questionText}</p>
                      <div className="space-y-2">
                        {(["A", "B", "C", "D"] as const).map(opt => {
                          const text = q[`option${opt}` as keyof Question] as string;
                          const isUser = userAnswer === opt;
                          const isRight = q.correctOption === opt;
                          return (
                            <div key={opt} className={`flex items-start gap-3 p-3 rounded-lg ${
                              isRight ? "bg-green-900/20 border border-green-700/30" :
                              isUser && !isRight ? "bg-red-900/20 border border-red-700/30" : "bg-navy-800/30"
                            }`}>
                              <span className={`flex-shrink-0 w-6 h-6 rounded flex items-center justify-center text-xs font-bold ${
                                isRight ? "bg-green-600 text-white" : isUser ? "bg-red-600 text-white" : "bg-navy-700 text-slate-400"
                              }`}>{opt}</span>
                              <span className={`text-sm ${isRight ? "text-green-300" : isUser ? "text-red-300" : "text-slate-300"}`}>{text}</span>
                              {isRight && <CheckCircle className="w-4 h-4 text-green-400 flex-shrink-0 ml-auto" />}
                              {isUser && !isRight && <XCircle className="w-4 h-4 text-red-400 flex-shrink-0 ml-auto" />}
                            </div>
                          );
                        })}
                      </div>
                      {hasSolutions && q.solution && (
                        <div className="mt-4 bg-electric/5 border border-electric/20 rounded-xl p-4">
                          <p className="text-electric text-xs font-semibold mb-2">💡 Solution</p>
                          <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">{q.solution}</p>
                        </div>
                      )}
                      {!hasSolutions && (
                        <div className="mt-3 text-center text-xs text-slate-500">
                          🔒 Upgrade to plus or pro plan to see detailed solutions
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
}