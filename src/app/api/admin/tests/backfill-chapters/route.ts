export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { adminLogs, questions, subjects, syllabusChapters, tests } from "@/db/schema";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { apiError } from "@/lib/api-errors";
import { parseJson } from "@/lib/validate";
import { findBackfillChapter, normalizeChapterTopic } from "@/lib/test-chapter-backfill";

const PRIVATE_HEADERS = { "Cache-Control": "no-store", Vary: "Authorization" };
const backfillSchema = z.object({ dryRun: z.boolean().optional().default(true) }).strict();

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, { allowSecret: false });
  if (!auth.ok) return auth.response;

  const parsed = await parseJson(req, backfillSchema);
  if (!parsed.ok) {
    parsed.response.headers.set("Cache-Control", "no-store");
    parsed.response.headers.set("Vary", "Authorization");
    return parsed.response;
  }
  const { dryRun } = parsed.data;

  try {
    const [activeTests, questionRows, chapters] = await Promise.all([
      db.select({ id: tests.id, title: tests.title, subjectId: tests.subjectId, chapterId: tests.chapterId })
        .from(tests).where(eq(tests.isActive, true)).orderBy(tests.id),
      db.select({ testId: questions.testId, topic: questions.topic })
        .from(questions).innerJoin(tests, eq(questions.testId, tests.id)).where(eq(tests.isActive, true)),
      db.select({ id: syllabusChapters.id, subjectId: syllabusChapters.subjectId, name: syllabusChapters.name })
        .from(syllabusChapters).innerJoin(subjects, eq(syllabusChapters.subjectId, subjects.id)),
    ]);

    const topicsByTest = new Map<number, Array<string | null>>();
    for (const row of questionRows) {
      const topics = topicsByTest.get(row.testId) ?? [];
      topics.push(row.topic);
      topicsByTest.set(row.testId, topics);
    }

    const wouldAssign: Array<{ testId: number; title: string; chapterId: number; chapterName: string }> = [];
    const alreadyAssigned: Array<{ testId: number; title: string; chapterId: number }> = [];
    const needsManualAssignment: Array<{ testId: number; title: string; subjectId: number | null; topics: string[] }> = [];
    const chapterById = new Map(chapters.map((chapter) => [chapter.id, chapter]));

    for (const test of activeTests) {
      if (test.chapterId !== null) {
        alreadyAssigned.push({ testId: test.id, title: test.title, chapterId: test.chapterId });
        continue;
      }
      const topicValues = Array.from(new Set((topicsByTest.get(test.id) ?? []).map(normalizeChapterTopic).filter(Boolean)));
      const chapterId = findBackfillChapter(topicsByTest.get(test.id) ?? [], test.subjectId, chapters);
      const chapter = chapterId === null ? undefined : chapterById.get(chapterId);
      if (!chapterId || !chapter) {
        needsManualAssignment.push({ testId: test.id, title: test.title, subjectId: test.subjectId, topics: topicValues });
        continue;
      }
      wouldAssign.push({ testId: test.id, title: test.title, chapterId, chapterName: chapter.name });
    }

    const assignedIds: number[] = [];
    if (!dryRun && wouldAssign.length) {
      // Batch updates and guard chapter_id IS NULL in SQL so a concurrent
      // manual assignment can never be overwritten by this backfill.
      for (let offset = 0; offset < wouldAssign.length; offset += 400) {
        const batch = wouldAssign.slice(offset, offset + 400);
        const values = sql.join(batch.map((item) => sql`(${item.testId}, ${item.chapterId})`), sql`, `);
        const result = await db.execute(sql`
          UPDATE tests AS target
          SET chapter_id = candidate.chapter_id
          FROM (VALUES ${values}) AS candidate(test_id, chapter_id)
          WHERE target.id = candidate.test_id AND target.chapter_id IS NULL AND target.is_active = true
          RETURNING target.id
        `);
        assignedIds.push(...(result.rows as Array<{ id: number }>).map((row) => row.id));
      }

      await db.insert(adminLogs).values({
        adminUid: auth.adminUid,
        action: "test_chapters_backfilled",
        metadata: JSON.stringify({ assignedCount: assignedIds.length, needsManualCount: needsManualAssignment.length }),
      });
    }

    return NextResponse.json({
      dryRun,
      activeTests: activeTests.length,
      matchedCount: wouldAssign.length,
      assignedCount: assignedIds.length,
      alreadyAssigned,
      wouldAssign,
      assignedTestIds: assignedIds,
      needsManualAssignment,
    }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("POST /api/admin/tests/backfill-chapters:", error);
    return apiError(500, "server_error", "Failed to backfill test chapters", PRIVATE_HEADERS);
  }
}
