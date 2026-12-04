export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { learningPathQuestions, learningPaths, learningQuizAttempts } from "@/db/schema";
import { getEntitlement } from "@/lib/entitlement";
import { gradeLearningQuiz, isAttemptSubmittable, type QuizChoice } from "@/lib/learning-progress-core";
import { apiError } from "@/lib/api-errors";
import { checkLearningRateLimit, canOpenLearningPath, LEARNING_PATH_HEADERS, requireLearningUser } from "@/lib/learning-path-api";
import { parseJson } from "@/lib/validate";

const submitSchema = z.object({
  attemptId: z.string().uuid(),
  answers: z.record(z.string().regex(/^[1-9]\d*$/), z.enum(["A", "B", "C", "D"])).refine((answers) => Object.keys(answers).length <= 5),
}).strict();

export async function POST(req: NextRequest, context: { params: { pathId: string } }) {
  const auth = await requireLearningUser(req);
  if (!auth.ok) return auth.response;
  const pathId = Number(context.params.pathId);
  if (!Number.isInteger(pathId) || pathId <= 0) return apiError(400, "invalid_input", "Invalid pathId", LEARNING_PATH_HEADERS);
  const parsed = await parseJson(req, submitSchema);
  if (!parsed.ok) {
    parsed.response.headers.set("Vary", "Authorization");
    return parsed.response;
  }

  try {
    const [path] = await db.select({ id: learningPaths.id, chapterId: learningPaths.chapterId, version: learningPaths.version, isFreePreview: learningPaths.isFreePreview })
      .from(learningPaths)
      .where(and(eq(learningPaths.id, pathId), eq(learningPaths.status, "published")))
      .limit(1);
    if (!path) return apiError(404, "not_found", "Learning path not found", LEARNING_PATH_HEADERS);
    const entitlement = await getEntitlement(auth.uid);
    if (!canOpenLearningPath(entitlement, path.isFreePreview)) {
      return apiError(403, "plus_required", "Plus access is required for this learning path", LEARNING_PATH_HEADERS);
    }
    const limited = await checkLearningRateLimit({ uid: auth.uid, key: "learning-quiz-submit", limit: 30, windowSec: 3600, failClosed: true, logLabel: "POST /api/learning-paths/[pathId]/quiz/submit" });
    if (limited) return limited;

    const [attempt] = await db.select().from(learningQuizAttempts)
      .where(and(
        eq(learningQuizAttempts.id, parsed.data.attemptId),
        eq(learningQuizAttempts.uid, auth.uid),
        eq(learningQuizAttempts.pathId, pathId),
      )).limit(1);
    if (!attempt) return apiError(404, "not_found", "Quiz attempt not found", LEARNING_PATH_HEADERS);
    if (attempt.pathVersion !== path.version) return apiError(409, "conflict", "Quiz content changed. Start a new attempt.", LEARNING_PATH_HEADERS);
    if (!isAttemptSubmittable(attempt.submittedAt, attempt.expiresAt, Date.now())) {
      return apiError(409, "conflict", "Quiz attempt is already submitted or expired", LEARNING_PATH_HEADERS);
    }

    const questionIds = attempt.questionIds;
    const allowedAnswerKeys = new Set(questionIds.map(String));
    if (Object.keys(parsed.data.answers).some((questionId) => !allowedAnswerKeys.has(questionId))) {
      return apiError(400, "invalid_input", "Answers contain a question outside this attempt", LEARNING_PATH_HEADERS);
    }
    const correctRows = await db.select({ id: learningPathQuestions.id, correctOption: learningPathQuestions.correctOption, solution: learningPathQuestions.solution })
      .from(learningPathQuestions)
      .where(and(eq(learningPathQuestions.pathId, pathId), inArray(learningPathQuestions.id, questionIds)));
    if (correctRows.some((question) => !["A", "B", "C", "D"].includes(question.correctOption))) {
      return apiError(409, "conflict", "Quiz questions changed. Start a new attempt.", LEARNING_PATH_HEADERS);
    }
    const correctById = new Map(correctRows.map((question) => [question.id, {
      ...question,
      correctOption: question.correctOption as "A" | "B" | "C" | "D",
    }]));
    let grade: ReturnType<typeof gradeLearningQuiz>;
    try {
      grade = gradeLearningQuiz(questionIds, correctById, parsed.data.answers as Record<string, QuizChoice>);
    } catch {
      return apiError(409, "conflict", "Quiz questions changed. Start a new attempt.", LEARNING_PATH_HEADERS);
    }

    const answersJson = JSON.stringify(parsed.data.answers);
    const submitResult = await db.execute(sql`
      WITH current_path AS MATERIALIZED (
        SELECT id FROM learning_paths
        WHERE id = ${pathId} AND status = 'published' AND version = ${path.version}
        FOR SHARE
      ), claimed_attempt AS (
        UPDATE learning_quiz_attempts
        SET submitted_at = now(), score = ${grade.score}, total = ${grade.total}, answers = ${answersJson}::jsonb
        WHERE id = ${attempt.id}
          AND uid = ${auth.uid}
          AND path_id = ${pathId}
          AND path_version = ${path.version}
          AND submitted_at IS NULL
          AND expires_at > now()
          AND EXISTS (SELECT 1 FROM current_path)
        RETURNING id
      ), progress_update AS (
        INSERT INTO learning_path_progress
          (uid, path_id, chapter_id, quiz_attempts, best_score, best_total, last_activity_at)
        SELECT ${auth.uid}, ${pathId}, ${path.chapterId}, 1, ${grade.score}, ${grade.total}, now()
        FROM claimed_attempt
        ON CONFLICT (uid, path_id) DO UPDATE SET
          quiz_attempts = learning_path_progress.quiz_attempts + 1,
          best_score = CASE
            WHEN learning_path_progress.best_score IS NULL OR learning_path_progress.best_total IS NULL
              OR EXCLUDED.best_score * learning_path_progress.best_total > learning_path_progress.best_score * EXCLUDED.best_total
            THEN EXCLUDED.best_score ELSE learning_path_progress.best_score END,
          best_total = CASE
            WHEN learning_path_progress.best_score IS NULL OR learning_path_progress.best_total IS NULL
              OR EXCLUDED.best_score * learning_path_progress.best_total > learning_path_progress.best_score * EXCLUDED.best_total
            THEN EXCLUDED.best_total ELSE learning_path_progress.best_total END,
          last_activity_at = now()
        RETURNING best_score AS "bestScore", best_total AS "bestTotal"
      )
      SELECT "bestScore", "bestTotal" FROM progress_update
    `);
    const best = submitResult.rows[0] as { bestScore: number; bestTotal: number } | undefined;
    if (!best) return apiError(409, "conflict", "Quiz attempt is already submitted or expired", LEARNING_PATH_HEADERS);

    return NextResponse.json({
      score: grade.score,
      total: grade.total,
      results: grade.results,
      best: { score: best.bestScore, total: best.bestTotal },
    }, { headers: LEARNING_PATH_HEADERS });
  } catch (error) {
    console.error("POST /api/learning-paths/[pathId]/quiz/submit:", error);
    return apiError(500, "server_error", "Failed to submit quiz", LEARNING_PATH_HEADERS);
  }
}
