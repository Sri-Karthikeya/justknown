export interface QuizQuestionAnswer {
  id: number;
  correctOption: "A" | "B" | "C" | "D";
  solution: string | null;
}

export type QuizChoice = "A" | "B" | "C" | "D";

export function gradeLearningQuiz(
  questionIds: number[],
  questionsById: Map<number, QuizQuestionAnswer>,
  answers: Record<string, QuizChoice>,
) {
  const results = questionIds.map((questionId) => {
    const question = questionsById.get(questionId);
    if (!question) throw new Error("A quiz question is no longer available");
    const chosen = answers[String(questionId)] ?? null;
    const correct = chosen === question.correctOption;
    return { questionId, chosen, correct, correctOption: question.correctOption, solution: question.solution };
  });
  return { score: results.filter((result) => result.correct).length, total: results.length, results };
}

export function isAttemptSubmittable(
  submittedAt: Date | number | null,
  expiresAt: Date | number,
  nowMs: number,
): boolean {
  const expiresAtMs = expiresAt instanceof Date ? expiresAt.getTime() : expiresAt;
  return submittedAt === null && Number.isFinite(expiresAtMs) && expiresAtMs > nowMs;
}

export function completionMissing(
  quizAttempts: number | null,
  bestScore: number | null,
  bestTotal: number | null,
  minQuizPercent: number,
): "quiz" | "quiz_score" | null {
  if (quizAttempts === null || quizAttempts < 1 || bestTotal === null || bestTotal <= 0 || bestScore === null) {
    return "quiz";
  }
  return bestScore * 100 >= minQuizPercent * bestTotal ? null : "quiz_score";
}
