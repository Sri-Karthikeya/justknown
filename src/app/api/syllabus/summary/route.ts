export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { and, eq, or, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { subjects, syllabusChapters } from "@/db/schema";
import { apiError, apiOk } from "@/lib/api-errors";
import { requireUser } from "@/lib/require-user";
import { getEntitlement } from "@/lib/entitlement";
import { adminDb } from "@/lib/firebase-admin";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireUser(req);
    if (!auth.ok) return auth.response;
    const { uid } = auth;

    const { searchParams } = new URL(req.url);
    const branch = searchParams.get("branch");

    const [entitlement, subjectRows] = await Promise.all([
      getEntitlement(uid),
      db
        .select({ id: subjects.id })
        .from(subjects)
        .where(branch ? or(isNull(subjects.branchId), eq(subjects.branchId, branch)) : undefined),
    ]);

    const canProficiency = entitlement.effectivePlan === "plus" || entitlement.effectivePlan === "pro";

    const subjectIds = new Set(subjectRows.map((s) => s.id));
    const chapterRows = subjectIds.size
      ? await db.select().from(syllabusChapters).where(eq(syllabusChapters.isActive, true))
      : [];
    const relevantChapters = chapterRows.filter((c) => subjectIds.has(c.subjectId));
    const totalChapters = relevantChapters.length;

    if (canProficiency) {
      const statsSnap = await adminDb.ref(`2027users/${uid}/progress/chapterStats`).get();
      const stats = statsSnap.exists() ? statsSnap.val() : {};
      let attempted = 0;
      let accuracySum = 0;
      for (const ch of relevantChapters) {
        const s = stats[ch.id];
        if (s && s.total > 0) {
          attempted++;
          accuracySum += Math.round((s.correct / s.total) * 100);
        }
      }
      const avgProficiency = attempted > 0 ? Math.round(accuracySum / attempted) : null;
      return apiOk({
        mode: "proficiency",
        totalChapters,
        attemptedChapters: attempted,
        avgProficiency,
      });
    }

    const markedSnap = await adminDb.ref(`2027users/${uid}/progress/syllabus`).get();
    const marked = markedSnap.exists() ? markedSnap.val() : {};
    const markedCount = relevantChapters.filter((c) => marked[c.id]).length;

    return apiOk({
      mode: "checklist",
      totalChapters,
      markedCount,
    });
  } catch (err) {
    console.error("/api/syllabus/summary:", err);
    return apiError(500, "server_error", "Failed to load summary");
  }
}
