export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminLogs, learningPathQuestions, learningPaths, syllabusChapters, syllabusTopics } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import { apiError } from "@/lib/api-errors";
import { importLearningPathsSchema } from "@/lib/admin-learning-paths";
import { parseYouTubeVideoId } from "@/lib/youtube";

const PRIVATE_HEADERS = { "Cache-Control": "no-store", Vary: "Authorization" };

function groupValidationErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const grouped = new Map<number, string[]>();
  for (const issue of issues) {
    const pathPosition = issue.path[1];
    const index = typeof pathPosition === "number" ? pathPosition : -1;
    const messages = grouped.get(index) ?? [];
    messages.push(issue.message);
    grouped.set(index, messages);
  }
  return Array.from(grouped, ([index, messages]) => ({ index, errors: messages }));
}

function questionRows(pathId: number, questions: Array<{
  questionText: string; options: string[]; correctOption: "A" | "B" | "C" | "D"; solution?: string | null; isActive?: boolean;
}>) {
  return questions.map((question, index) => ({
    pathId,
    position: index + 1,
    questionText: question.questionText,
    optionA: question.options[0],
    optionB: question.options[1],
    optionC: question.options[2],
    optionD: question.options[3],
    correctOption: question.correctOption,
    solution: question.solution ?? null,
    isActive: question.isActive ?? true,
  }));
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  let raw: unknown;
  try {
    const reader = req.body?.getReader();
    if (!reader) return apiError(400, "invalid_input", "Invalid request body", PRIVATE_HEADERS);
    try {
      const decoder = new TextDecoder();
      let body = "";
      let bytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 512 * 1024) {
          await reader.cancel();
          return apiError(413, "invalid_input", "Import body exceeds 512 KB", PRIVATE_HEADERS);
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
      raw = JSON.parse(body);
    } finally {
      reader.releaseLock();
    }
  } catch {
    return apiError(400, "invalid_input", "Invalid JSON body", PRIVATE_HEADERS);
  }
  const parsed = importLearningPathsSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({
      error: "Invalid learning path import",
      pathErrors: groupValidationErrors(parsed.error.issues),
    }, { status: 400, headers: PRIVATE_HEADERS });
  }
  const data = parsed.data;

  try {
    const [chapter] = await db.select({ id: syllabusChapters.id }).from(syllabusChapters)
      .where(eq(syllabusChapters.id, data.chapterId)).limit(1);
    if (!chapter) return apiError(400, "invalid_input", "Chapter does not exist", PRIVATE_HEADERS);

    const existingPaths = await db.select().from(learningPaths)
      .where(eq(learningPaths.chapterId, data.chapterId)).limit(31);
    if (existingPaths.length > 30) return apiError(409, "conflict", "Chapter has more than 30 existing paths", PRIVATE_HEADERS);
    const hasSinglePath = existingPaths.some((path) => path.topicId === null);
    const hasTopicPath = existingPaths.some((path) => path.topicId !== null);
    if ((hasSinglePath && data.paths.some((path) => path.topicId !== null)) ||
        (hasTopicPath && data.paths.some((path) => path.topicId === null))) {
      return apiError(409, "conflict", "A chapter cannot mix a single-unit path with topic paths", PRIVATE_HEADERS);
    }
    const incomingTopicIds = new Set(data.paths.map((path) => path.topicId));
    const allTopicIds = data.paths.flatMap((path) => path.topicId === null ? [] : [path.topicId]);
    const topicRows = allTopicIds.length
      ? await db.select({ id: syllabusTopics.id }).from(syllabusTopics)
        .where(and(inArray(syllabusTopics.id, allTopicIds), eq(syllabusTopics.chapterId, data.chapterId)))
      : [];
    const validTopicIds = new Set(topicRows.map((topic) => topic.id));
    const existingByTopic = new Map(existingPaths.map((path) => [path.topicId, path]));
    const extraExisting = existingPaths.filter((path) => !incomingTopicIds.has(path.topicId)).length;
    if (existingPaths.length - extraExisting + data.paths.filter((path) => !existingByTopic.has(path.topicId)).length > 30) {
      return apiError(409, "conflict", "A chapter may have at most 30 paths", PRIVATE_HEADERS);
    }

    const report = data.paths.map((path, index) => {
      const errors = path.topicId !== null && !validTopicIds.has(path.topicId)
        ? [`Topic ${path.topicId} does not belong to this chapter`]
        : [];
      return {
        index,
        topicId: path.topicId,
        pathId: existingByTopic.get(path.topicId)?.id ?? null,
        operation: existingByTopic.has(path.topicId) ? "update" as const : "create" as const,
        status: errors.length ? "error" as const : "valid" as const,
        errors,
      };
    });
    if (report.some((path) => path.status === "error")) {
      return NextResponse.json({ dryRun: data.dryRun, chapterId: data.chapterId, paths: report }, {
        status: data.dryRun ? 200 : 400,
        headers: PRIVATE_HEADERS,
      });
    }
    if (data.dryRun) return NextResponse.json({ dryRun: true, chapterId: data.chapterId, paths: report }, { headers: PRIVATE_HEADERS });

    const changes: Array<{ pathId: number; operation: "created" | "updated" }> = [];
    for (const [index, path] of data.paths.entries()) {
      const oldPath = existingByTopic.get(path.topicId);
      const videoId = path.video ? parseYouTubeVideoId(path.video.url) : null;
      const values = {
        position: path.position,
        title: path.title,
        summary: path.summary ?? null,
        estMinutes: path.estMinutes,
        bodyMd: path.bodyMd,
        keyPoints: path.keyPoints,
        videoId,
        videoTitle: path.video?.title ?? null,
        videoChannel: path.video?.channel ?? null,
        videoMinutes: path.video?.minutes ?? null,
        videoLanguage: path.video?.language ?? null,
        videoStartSeconds: path.video?.startSeconds ?? null,
        isFreePreview: path.isFreePreview,
        minQuizPercent: path.minQuizPercent,
        status: "draft" as const,
        updatedAt: new Date(),
      };

      let pathId: number;
      if (oldPath) {
        pathId = oldPath.id;
        const qRows = questionRows(pathId, path.questions);
        const replace = db.delete(learningPathQuestions).where(eq(learningPathQuestions.pathId, pathId));
        const update = db.update(learningPaths).set({ ...values, version: sql`${learningPaths.version} + 1` }).where(eq(learningPaths.id, pathId));
        await db.batch([replace, db.insert(learningPathQuestions).values(qRows), update]);
        changes.push({ pathId, operation: "updated" });
      } else {
        const [created] = await db.insert(learningPaths).values({ chapterId: data.chapterId, topicId: path.topicId, ...values })
          .returning({ id: learningPaths.id });
        pathId = created.id;
        const qRows = questionRows(pathId, path.questions);
        await db.insert(learningPathQuestions).values(qRows);
        changes.push({ pathId, operation: "created" });
      }
      report[index].pathId = pathId;
    }

    await db.insert(adminLogs).values({
      adminUid: auth.adminUid,
      action: "learning_paths_imported",
      metadata: JSON.stringify({ chapterId: data.chapterId, paths: changes }),
    });
    return NextResponse.json({ dryRun: false, chapterId: data.chapterId, paths: report }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("POST /api/admin/learning-paths/import:", error);
    return apiError(500, "server_error", "Failed to import learning paths", PRIVATE_HEADERS);
  }
}
