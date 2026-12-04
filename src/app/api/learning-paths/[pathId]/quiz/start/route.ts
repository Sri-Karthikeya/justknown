export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { learningPathQuestions, learningPaths, learningQuizAttempts } from "@/db/schema";
import { PUBLIC_QUESTION_COLUMNS } from "@/lib/learning-paths";
import { getEntitlement } from "@/lib/entitlement";
import { apiError } from "@/lib/api-errors";
import { checkLearningRateLimit, canOpenLearningPath, LEARNING_PATH_HEADERS, requireLearningUser } from "@/lib/learning-path-api";

export async function POST(req: NextRequest, context: { params: { pathId: string } }) {
  const auth = await requireLearningUser(req);
  if (!auth.ok) return auth.response;
  const pathId = Number(context.params.pathId);
  if (!Number.isInteger(pathId) || pathId <= 0) return apiError(400, "invalid_input", "Invalid pathId", LEARNING_PATH_HEADERS);

  try {
    const [currentPath] = await db.select({ id: learningPaths.id, version: learningPaths.version, isFreePreview: learningPaths.isFreePreview, status: learningPaths.status })
      .from(learningPaths).where(and(eq(learningPaths.id, pathId), eq(learningPaths.status, "published"))).limit(1);
    if (!currentPath || currentPath.status !== "published") return apiError(404, "not_found", "Learning path not found", LEARNING_PATH_HEADERS);

    const entitlement = await getEntitlement(auth.uid);
    if (!canOpenLearningPath(entitlement, currentPath.isFreePreview)) {
      return apiError(403, "plus_required", "Plus access is required for this learning path", LEARNING_PATH_HEADERS);
    }
    const limited = await checkLearningRateLimit({ uid: auth.uid, key: "learning-quiz-start", limit: 30, windowSec: 3600, failClosed: true, logLabel: "POST /api/learning-paths/[pathId]/quiz/start" });
    if (limited) return limited;

    const questions = await db.select(PUBLIC_QUESTION_COLUMNS).from(learningPathQuestions)
      .where(and(eq(learningPathQuestions.pathId, pathId), eq(learningPathQuestions.isActive, true)))
      .orderBy(asc(learningPathQuestions.position), asc(learningPathQuestions.id));
    if (questions.length < 3 || questions.length > 5) {
      return apiError(409, "conflict", "This learning path does not have a valid quiz yet", LEARNING_PATH_HEADERS);
    }

    const attemptId = randomUUID();
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    await db.insert(learningQuizAttempts).values({
      id: attemptId,
      uid: auth.uid,
      pathId,
      pathVersion: currentPath.version,
      questionIds: questions.map((question) => question.id),
      expiresAt,
    });
    return NextResponse.json({
      attemptId,
      questions: questions.map((question) => ({
        id: question.id,
        position: question.position,
        text: question.questionText,
        options: { A: question.optionA, B: question.optionB, C: question.optionC, D: question.optionD },
      })),
    }, { headers: LEARNING_PATH_HEADERS });
  } catch (error) {
    console.error("POST /api/learning-paths/[pathId]/quiz/start:", error);
    return apiError(500, "server_error", "Failed to start quiz", LEARNING_PATH_HEADERS);
  }
}
