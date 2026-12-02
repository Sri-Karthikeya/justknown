export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { and, eq, or, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { subjects, syllabusChapters } from "@/db/schema";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";
import { getEffectivePlan } from "@/types";

export async function GET(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const { searchParams } = new URL(req.url);
    const branch = searchParams.get("branch");

    const [planSnap, subjectRows] = await Promise.all([
      adminDb.ref(`2027users/${uid}/plan`).get(),
      db
        .select({ id: subjects.id })
        .from(subjects)
        .where(branch ? or(isNull(subjects.branchId), eq(subjects.branchId, branch)) : undefined),
    ]);

    const plan = planSnap.exists() ? planSnap.val() : null;
    const effectivePlan = plan ? getEffectivePlan(plan) : "free";
    const canProficiency = effectivePlan === "plus" || effectivePlan === "pro";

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
      return NextResponse.json({
        mode: "proficiency",
        totalChapters,
        attemptedChapters: attempted,
        avgProficiency,
      });
    }

    const markedSnap = await adminDb.ref(`2027users/${uid}/progress/syllabus`).get();
    const marked = markedSnap.exists() ? markedSnap.val() : {};
    const markedCount = relevantChapters.filter((c) => marked[c.id]).length;

    return NextResponse.json({
      mode: "checklist",
      totalChapters,
      markedCount,
    });
  } catch (err) {
    console.error("/api/syllabus/summary:", err);
    return NextResponse.json({ error: "Failed to load summary" }, { status: 500 });
  }
}