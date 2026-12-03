export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { adminLogs, learningPathProgress, learningPaths, syllabusChapters } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { apiError } from "@/lib/api-errors";
import { parseJson } from "@/lib/validate";
import { isChapterComplete } from "@/lib/chapter-completion";

const PRIVATE_HEADERS = { "Cache-Control": "no-store", Vary: "Authorization" };
const reconcileSchema = z.object({
  uid: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  chapterId: z.number().int().positive(),
  dryRun: z.boolean().optional().default(true),
}).strict();

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const parsed = await parseJson(req, reconcileSchema);
  if (!parsed.ok) return parsed.response;
  const { uid, chapterId, dryRun } = parsed.data;

  try {
    const [chapter] = await db.select({ id: syllabusChapters.id }).from(syllabusChapters)
      .where(eq(syllabusChapters.id, chapterId)).limit(1);
    if (!chapter) return apiError(400, "invalid_input", "Chapter does not exist", PRIVATE_HEADERS);
    const paths = await db.select({ id: learningPaths.id }).from(learningPaths)
      .where(and(eq(learningPaths.chapterId, chapterId), eq(learningPaths.status, "published")))
      .orderBy(asc(learningPaths.position), asc(learningPaths.id)).limit(31);
    if (paths.length > 30) return apiError(409, "conflict", "Chapter has more than 30 published paths", PRIVATE_HEADERS);
    const pathIds = paths.map((path) => path.id);
    const progress = pathIds.length
      ? await db.select({ pathId: learningPathProgress.pathId, completedAt: learningPathProgress.completedAt })
        .from(learningPathProgress)
        .where(and(eq(learningPathProgress.uid, uid), eq(learningPathProgress.chapterId, chapterId)))
      : [];
    const completedIds = new Set(progress.filter((row) => row.completedAt !== null).map((row) => row.pathId));
    const completed = isChapterComplete(pathIds, completedIds);
    const flagRef = adminDb.ref(`2027users/${uid}/progress/syllabus/${chapterId}`);
    const currentFlag = (await flagRef.get()).val() === true;
    const shouldMark = completed && !currentFlag;
    if (!dryRun && shouldMark) await flagRef.set(true);

    if (!dryRun) {
      await db.insert(adminLogs).values({
        adminUid: auth.adminUid,
        action: "learning_path_chapter_reconciled",
        metadata: JSON.stringify({ uid, chapterId, publishedPathCount: pathIds.length, completedPathCount: completedIds.size, marked: shouldMark }),
      });
    }
    return NextResponse.json({
      dryRun,
      uid,
      chapterId,
      publishedPathCount: pathIds.length,
      completedPathCount: pathIds.filter((id) => completedIds.has(id)).length,
      complete: completed,
      alreadyMarked: currentFlag,
      wouldMark: shouldMark,
      marked: !dryRun && shouldMark,
    }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("POST /api/admin/learning-paths/reconcile:", error);
    return apiError(500, "server_error", "Failed to reconcile chapter progress", PRIVATE_HEADERS);
  }
}
