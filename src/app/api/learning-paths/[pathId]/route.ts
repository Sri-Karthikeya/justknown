export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

import { NextRequest, NextResponse } from "next/server";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { learningPathProgress, learningPathQuestions, learningPaths, subjects, syllabusChapters, syllabusTopics } from "@/db/schema";
import { getEntitlement } from "@/lib/entitlement";
import { renderLearningMarkdown } from "@/lib/markdown";
import { isChapterComplete } from "@/lib/chapter-completion";
import { youtubeWatchUrl } from "@/lib/youtube";
import { apiError } from "@/lib/api-errors";
import { checkLearningRateLimit, canOpenLearningPath, LEARNING_PATH_HEADERS, requireLearningUser } from "@/lib/learning-path-api";

export async function GET(req: NextRequest, context: { params: { pathId: string } }) {
  const auth = await requireLearningUser(req);
  if (!auth.ok) return auth.response;
  const pathId = Number(context.params.pathId);
  if (!Number.isInteger(pathId) || pathId <= 0) {
    return apiError(400, "invalid_input", "Invalid pathId", LEARNING_PATH_HEADERS);
  }

  const hourlyLimit = await checkLearningRateLimit({ uid: auth.uid, key: "learning-path-detail-hour", limit: 60, windowSec: 3600, failClosed: false, logLabel: "GET /api/learning-paths/[pathId]" });
  if (hourlyLimit) return hourlyLimit;
  const dailyLimit = await checkLearningRateLimit({ uid: auth.uid, key: "learning-path-detail-day", limit: 200, windowSec: 86400, failClosed: false, logLabel: "GET /api/learning-paths/[pathId]" });
  if (dailyLimit) return dailyLimit;

  try {
    const [row] = await db.select({
      path: learningPaths,
      chapterName: syllabusChapters.name,
      chapterNo: syllabusChapters.chapterNo,
      subjectId: subjects.id,
      subjectName: subjects.name,
      topicId: syllabusTopics.id,
      topicName: syllabusTopics.name,
    }).from(learningPaths)
      .innerJoin(syllabusChapters, eq(learningPaths.chapterId, syllabusChapters.id))
      .innerJoin(subjects, eq(syllabusChapters.subjectId, subjects.id))
      .leftJoin(syllabusTopics, eq(learningPaths.topicId, syllabusTopics.id))
      .where(and(eq(learningPaths.id, pathId), eq(learningPaths.status, "published"), eq(syllabusChapters.isActive, true)))
      .limit(1);
    if (!row) return apiError(404, "not_found", "Learning path not found", LEARNING_PATH_HEADERS);

    const entitlement = await getEntitlement(auth.uid);
    if (!canOpenLearningPath(entitlement, row.path.isFreePreview)) {
      return apiError(403, "plus_required", "Plus access is required for this learning path", LEARNING_PATH_HEADERS);
    }

    const siblings = await db.select({ id: learningPaths.id, title: learningPaths.title, position: learningPaths.position })
      .from(learningPaths)
      .where(and(eq(learningPaths.chapterId, row.path.chapterId), eq(learningPaths.status, "published")))
      .orderBy(asc(learningPaths.position), asc(learningPaths.id));
    const siblingIds = siblings.map((sibling) => sibling.id);
    const [progressRows, quizCountRows] = siblingIds.length
      ? await Promise.all([
          db.select({ pathId: learningPathProgress.pathId, quizAttempts: learningPathProgress.quizAttempts, bestScore: learningPathProgress.bestScore, bestTotal: learningPathProgress.bestTotal, completedAt: learningPathProgress.completedAt })
            .from(learningPathProgress)
            .where(and(eq(learningPathProgress.uid, auth.uid), inArray(learningPathProgress.pathId, siblingIds))),
          db.select({ count: count() }).from(learningPathQuestions)
            .where(and(eq(learningPathQuestions.pathId, pathId), eq(learningPathQuestions.isActive, true))),
        ])
      : [[], [{ count: 0 }]];
    const progressByPath = new Map(progressRows.map((progress) => [progress.pathId, progress]));
    const completedIds = new Set(progressRows.filter((progress) => progress.completedAt !== null).map((progress) => progress.pathId));
    const currentProgress = progressByPath.get(pathId);
    const siblingItems = siblings.map((sibling) => ({
      pathId: sibling.id,
      title: sibling.title,
      status: progressByPath.get(sibling.id)?.completedAt
        ? "completed"
        : (progressByPath.get(sibling.id)?.quizAttempts ?? 0) > 0
          ? "in_progress"
          : "not_started",
      position: sibling.position,
    }));
    const siblingIndex = siblings.findIndex((sibling) => sibling.id === pathId);
    const nextSibling = siblingIndex >= 0 ? siblings[siblingIndex + 1] : undefined;
    const bodyHtml = renderLearningMarkdown(row.path.bodyMd);
    const video = row.path.videoId
      ? {
          url: youtubeWatchUrl(row.path.videoId, row.path.videoStartSeconds),
          title: row.path.videoTitle,
          channel: row.path.videoChannel,
          minutes: row.path.videoMinutes,
          language: row.path.videoLanguage,
        }
      : null;

    return NextResponse.json({
      path: {
        id: row.path.id,
        title: row.path.title,
        summary: row.path.summary,
        estMinutes: row.path.estMinutes,
        version: row.path.version,
        minQuizPercent: row.path.minQuizPercent,
        bodyHtml,
        keyPoints: row.path.keyPoints,
        video,
        isFreePreview: row.path.isFreePreview,
      },
      chapter: {
        id: row.path.chapterId,
        name: row.chapterName,
        subject: { id: row.subjectId, name: row.subjectName },
        topicsTotal: siblings.length,
        topicsCompleted: completedIds.size,
        completed: isChapterComplete(siblingIds, completedIds),
      },
      topic: row.topicId === null ? null : { id: row.topicId, name: row.topicName },
      siblings: siblingItems,
      next: nextSibling ? { pathId: nextSibling.id, title: nextSibling.title } : null,
      quiz: {
        count: Number(quizCountRows[0]?.count ?? 0),
        attempts: currentProgress?.quizAttempts ?? 0,
        bestScore: currentProgress?.bestScore ?? null,
        bestTotal: currentProgress?.bestTotal ?? null,
      },
      progress: { completed: currentProgress?.completedAt != null, completedAt: currentProgress?.completedAt ?? null },
      links: { moreTests: `/tests?subject=${row.subjectId}&chapter=${row.path.chapterId}` },
    }, { headers: LEARNING_PATH_HEADERS });
  } catch (error) {
    console.error("GET /api/learning-paths/[pathId]:", error);
    return apiError(500, "server_error", "Failed to load learning path", LEARNING_PATH_HEADERS);
  }
}
