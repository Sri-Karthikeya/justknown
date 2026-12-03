export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminLogs, learningPathQuestions, learningPaths, syllabusTopics } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import { apiError } from "@/lib/api-errors";

const PRIVATE_HEADERS = { "Cache-Control": "no-store", Vary: "Authorization" };

export async function POST(req: NextRequest, context: { params: { pathId: string } }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const pathId = Number(context.params.pathId);
  if (!Number.isInteger(pathId) || pathId <= 0) return apiError(400, "invalid_input", "Invalid pathId", PRIVATE_HEADERS);

  try {
    const [path] = await db.select().from(learningPaths).where(eq(learningPaths.id, pathId)).limit(1);
    if (!path) return apiError(404, "not_found", "Learning path not found", PRIVATE_HEADERS);
    if (!path.bodyMd.trim()) return apiError(409, "conflict", "Add learning content before publishing", PRIVATE_HEADERS);

    const questions = await db.select().from(learningPathQuestions).where(eq(learningPathQuestions.pathId, pathId));
    const activeQuestions = questions.filter((question) => question.isActive);
    if (activeQuestions.length < 3 || activeQuestions.length > 5) {
      return apiError(409, "conflict", "A published path needs 3 to 5 active quiz questions", PRIVATE_HEADERS);
    }
    if (activeQuestions.some((question) => !["A", "B", "C", "D"].includes(question.correctOption))) {
      return apiError(409, "conflict", "Every active quiz question needs a valid correct option", PRIVATE_HEADERS);
    }
    if (path.topicId !== null) {
      const [topic] = await db.select({ id: syllabusTopics.id }).from(syllabusTopics)
        .where(and(eq(syllabusTopics.id, path.topicId), eq(syllabusTopics.chapterId, path.chapterId))).limit(1);
      if (!topic) return apiError(409, "conflict", "The selected topic does not belong to this chapter", PRIVATE_HEADERS);
    }
    const otherPaths = await db.select({ id: learningPaths.id, topicId: learningPaths.topicId }).from(learningPaths)
      .where(and(eq(learningPaths.chapterId, path.chapterId), ne(learningPaths.id, pathId))).limit(31);
    if (otherPaths.length >= 30) {
      return apiError(409, "conflict", "A chapter may have at most 30 paths", PRIVATE_HEADERS);
    }
    if ((path.topicId === null && otherPaths.length > 0) || otherPaths.some((item) => item.topicId === null)) {
      return apiError(409, "conflict", "A chapter cannot mix a single-unit path with topic paths", PRIVATE_HEADERS);
    }
    if (path.videoId && !/^[A-Za-z0-9_-]{11}$/.test(path.videoId)) {
      return apiError(409, "conflict", "The stored YouTube video ID is invalid", PRIVATE_HEADERS);
    }

    await db.update(learningPaths).set({ status: "published", updatedAt: new Date() }).where(eq(learningPaths.id, pathId));
    await db.insert(adminLogs).values({ adminUid: auth.adminUid, action: "learning_path_published", metadata: JSON.stringify({ pathId, chapterId: path.chapterId }) });
    return NextResponse.json({ success: true, status: "published" }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("POST /api/admin/learning-paths/[pathId]/publish:", error);
    return apiError(500, "server_error", "Failed to publish learning path", PRIVATE_HEADERS);
  }
}
