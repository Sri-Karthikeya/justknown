export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminLogs, learningPathQuestions, learningPaths, syllabusChapters, syllabusTopics } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import { apiError } from "@/lib/api-errors";
import { parseJson } from "@/lib/validate";
import { createPathSchema, pathValuesToInsert } from "@/lib/admin-learning-paths";

const PRIVATE_HEADERS = { "Cache-Control": "no-store", Vary: "Authorization" };

async function logWrite(adminUid: string, action: string, metadata: Record<string, unknown>) {
  await db.insert(adminLogs).values({ adminUid, action, metadata: JSON.stringify(metadata) });
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const rawChapterId = new URL(req.url).searchParams.get("chapterId");
  const chapterId = Number(rawChapterId);
  if (!rawChapterId || !Number.isInteger(chapterId) || chapterId <= 0) {
    return apiError(400, "invalid_input", "A valid chapterId is required", PRIVATE_HEADERS);
  }

  try {
    const paths = await db.select().from(learningPaths)
      .where(eq(learningPaths.chapterId, chapterId))
      .orderBy(asc(learningPaths.position), asc(learningPaths.id))
      .limit(100);
    const questions = paths.length
      ? await db.select().from(learningPathQuestions)
        .where(inArray(learningPathQuestions.pathId, paths.map((path) => path.id)))
        .orderBy(asc(learningPathQuestions.position), asc(learningPathQuestions.id))
      : [];
    const byPath = new Map<number, typeof questions>();
    for (const question of questions) {
      const list = byPath.get(question.pathId) ?? [];
      list.push(question);
      byPath.set(question.pathId, list);
    }
    return NextResponse.json({ paths: paths.map((path) => ({ ...path, questions: byPath.get(path.id) ?? [] })) }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("GET /api/admin/learning-paths:", error);
    return apiError(500, "server_error", "Failed to load learning paths", PRIVATE_HEADERS);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const parsed = await parseJson(req, createPathSchema);
  if (!parsed.ok) return parsed.response;

  const data = parsed.data;
  try {
    const [chapter] = await db.select({ id: syllabusChapters.id }).from(syllabusChapters)
      .where(eq(syllabusChapters.id, data.chapterId)).limit(1);
    if (!chapter) return apiError(400, "invalid_input", "Chapter does not exist", PRIVATE_HEADERS);

    if (data.topicId !== null) {
      const [topic] = await db.select({ id: syllabusTopics.id }).from(syllabusTopics)
        .where(and(eq(syllabusTopics.id, data.topicId), eq(syllabusTopics.chapterId, data.chapterId))).limit(1);
      if (!topic) return apiError(400, "invalid_input", "Topic does not belong to this chapter", PRIVATE_HEADERS);
    }

    const existing = await db.select({ id: learningPaths.id, topicId: learningPaths.topicId })
      .from(learningPaths).where(eq(learningPaths.chapterId, data.chapterId)).limit(31);
    if (existing.length >= 30) return apiError(409, "conflict", "A chapter may have at most 30 paths", PRIVATE_HEADERS);
    const hasSinglePath = existing.some((path) => path.topicId === null);
    const hasTopicPaths = existing.some((path) => path.topicId !== null);
    const duplicate = existing.some((path) => path.topicId === data.topicId);
    if ((hasSinglePath && data.topicId !== null) || (hasTopicPaths && data.topicId === null)) {
      return apiError(409, "conflict", "A chapter cannot mix a single-unit path with topic paths", PRIVATE_HEADERS);
    }
    if (duplicate) return apiError(409, "conflict", "A path already exists for this chapter and topic", PRIVATE_HEADERS);

    const [created] = await db.insert(learningPaths).values(pathValuesToInsert(data)).returning({ id: learningPaths.id });
    await logWrite(auth.adminUid, "learning_path_created", { pathId: created.id, chapterId: data.chapterId, topicId: data.topicId });
    return NextResponse.json({ pathId: created.id }, { status: 201, headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("POST /api/admin/learning-paths:", error);
    return apiError(500, "server_error", "Failed to create learning path", PRIVATE_HEADERS);
  }
}
