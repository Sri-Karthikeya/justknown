export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { learningPathProgress, learningPaths } from "@/db/schema";
import { getEntitlement } from "@/lib/entitlement";
import { isChapterComplete } from "@/lib/chapter-completion";
import { completionMissing } from "@/lib/learning-progress-core";
import { markChapterComplete } from "@/lib/syllabus-progress";
import { apiError } from "@/lib/api-errors";
import { checkLearningRateLimit, canOpenLearningPath, LEARNING_PATH_HEADERS, requireLearningUser } from "@/lib/learning-path-api";

export async function POST(req: NextRequest, context: { params: { pathId: string } }) {
  const auth = await requireLearningUser(req);
  if (!auth.ok) return auth.response;
  const pathId = Number(context.params.pathId);
  if (!Number.isInteger(pathId) || pathId <= 0) return apiError(400, "invalid_input", "Invalid pathId", LEARNING_PATH_HEADERS);

  try {
    const [path] = await db.select({
      id: learningPaths.id,
      chapterId: learningPaths.chapterId,
      version: learningPaths.version,
      minQuizPercent: learningPaths.minQuizPercent,
      isFreePreview: learningPaths.isFreePreview,
    }).from(learningPaths)
      .where(and(eq(learningPaths.id, pathId), eq(learningPaths.status, "published")))
      .limit(1);
    if (!path) return apiError(404, "not_found", "Learning path not found", LEARNING_PATH_HEADERS);

    const entitlement = await getEntitlement(auth.uid);
    if (!canOpenLearningPath(entitlement, path.isFreePreview)) {
      return apiError(403, "plus_required", "Plus access is required for this learning path", LEARNING_PATH_HEADERS);
    }
    const limited = await checkLearningRateLimit({ uid: auth.uid, key: "learning-path-complete", limit: 30, windowSec: 3600, failClosed: true, logLabel: "POST /api/learning-paths/[pathId]/complete" });
    if (limited) return limited;

    const [progress] = await db.select({
      quizAttempts: learningPathProgress.quizAttempts,
      bestScore: learningPathProgress.bestScore,
      bestTotal: learningPathProgress.bestTotal,
    }).from(learningPathProgress)
      .where(and(eq(learningPathProgress.uid, auth.uid), eq(learningPathProgress.pathId, pathId)))
      .limit(1);
    const missing = completionMissing(progress?.quizAttempts ?? null, progress?.bestScore ?? null, progress?.bestTotal ?? null, path.minQuizPercent);
    if (missing) return NextResponse.json({ error: "Complete the quiz requirements first", code: "conflict", missing: [missing] }, { status: 409, headers: LEARNING_PATH_HEADERS });

    const completionResult = await db.execute(sql`
      WITH current_path AS MATERIALIZED (
        SELECT id FROM learning_paths
        WHERE id = ${pathId} AND status = 'published' AND version = ${path.version}
        FOR SHARE
      ), completed_progress AS (
        UPDATE learning_path_progress AS progress
        SET completed_at = COALESCE(progress.completed_at, now()),
            completed_version = COALESCE(progress.completed_version, ${path.version}),
            last_activity_at = now()
        FROM current_path
        WHERE progress.uid = ${auth.uid} AND progress.path_id = ${pathId}
        RETURNING progress.completed_at AS "completedAt"
      )
      SELECT "completedAt" FROM completed_progress
    `);
    const completedProgress = completionResult.rows[0] as { completedAt: Date } | undefined;
    if (!completedProgress) return apiError(409, "conflict", "Path changed or a quiz attempt is required before completing this path", LEARNING_PATH_HEADERS);

    const chapterPaths = await db.select({ id: learningPaths.id, title: learningPaths.title, position: learningPaths.position })
      .from(learningPaths)
      .where(and(eq(learningPaths.chapterId, path.chapterId), eq(learningPaths.status, "published")))
      .orderBy(asc(learningPaths.position), asc(learningPaths.id));
    const chapterPathIds = chapterPaths.map((chapterPath) => chapterPath.id);
    const chapterProgress = chapterPathIds.length
      ? await db.select({ pathId: learningPathProgress.pathId, completedAt: learningPathProgress.completedAt })
        .from(learningPathProgress)
        .where(and(eq(learningPathProgress.uid, auth.uid), inArray(learningPathProgress.pathId, chapterPathIds)))
      : [];
    const completedPathIds = new Set(chapterProgress.filter((row) => row.completedAt !== null).map((row) => row.pathId));
    const chapterCompleted = isChapterComplete(chapterPathIds, completedPathIds);
    if (chapterCompleted) {
      try {
        await markChapterComplete(auth.uid, path.chapterId);
      } catch (error) {
        console.error("POST /api/learning-paths/[pathId]/complete: failed to mark Syllabus chapter", error);
        return apiError(503, "try_again", "Progress saved. Retry to sync the Syllabus.", LEARNING_PATH_HEADERS);
      }
    }

    const nextIndex = chapterPaths.findIndex((chapterPath) => chapterPath.id === pathId) + 1;
    const nextPath = nextIndex > 0 ? chapterPaths[nextIndex] : undefined;
    return NextResponse.json({
      completed: true,
      completedAt: completedProgress.completedAt,
      chapter: {
        id: path.chapterId,
        topicsTotal: chapterPathIds.length,
        topicsCompleted: chapterPathIds.filter((id) => completedPathIds.has(id)).length,
        completed: chapterCompleted,
      },
      next: nextPath ? { pathId: nextPath.id, title: nextPath.title } : null,
    }, { headers: LEARNING_PATH_HEADERS });
  } catch (error) {
    console.error("POST /api/learning-paths/[pathId]/complete:", error);
    return apiError(500, "server_error", "Failed to complete learning path", LEARNING_PATH_HEADERS);
  }
}
