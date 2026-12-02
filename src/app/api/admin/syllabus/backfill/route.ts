export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { questions, syllabusChapters, tests } from "@/db/schema";
import { adminDb } from "@/lib/firebase-admin";

function isAdmin(req: NextRequest) {
  return req.headers.get("x-admin-secret") === process.env.ADMIN_SECRET;
}

function normalize(name: string) {
  return name.trim().toLowerCase();
}

// Runs a list of async jobs with limited concurrency, instead of either
// awaiting one-by-one (slow) or firing all at once (can overwhelm Firebase
// on a large user base).
async function runWithConcurrency<T>(items: T[], limit: number, worker: (item: T) => Promise<void>) {
  let cursor = 0;
  async function next(): Promise<void> {
    const i = cursor++;
    if (i >= items.length) return;
    await worker(items[i]);
    return next();
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, next));
}

export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    // ── 1. Load reference data once ────────────────────────────────────
    const [chapterRows, testRows, questionRows] = await Promise.all([
      db.select().from(syllabusChapters).where(eq(syllabusChapters.isActive, true)),
      db.select({ id: tests.id, subjectId: tests.subjectId }).from(tests),
      db
        .select({
          testId: questions.testId,
          questionNo: questions.questionNo,
          subjectId: questions.subjectId,
          topic: questions.topic,
          correctOption: questions.correctOption,
        })
        .from(questions),
    ]);

    // subjectId -> normalized chapter name -> chapterId
    const chapterLookup = new Map<string, Map<string, number>>();
    for (const ch of chapterRows) {
      const key = String(ch.subjectId);
      if (!chapterLookup.has(key)) chapterLookup.set(key, new Map());
      chapterLookup.get(key)!.set(normalize(ch.name), ch.id);
    }

    // testId -> subjectId
    const testSubject = new Map<number, number | null>();
    for (const t of testRows) testSubject.set(t.id, t.subjectId);

    // testId -> questionNo -> question metadata
    const questionsByTest = new Map<number, Map<number, {
      subjectId: number | null;
      topic: string | null;
      correctOption: string;
    }>>();
    for (const q of questionRows) {
      if (!questionsByTest.has(q.testId)) questionsByTest.set(q.testId, new Map());
      questionsByTest.get(q.testId)!.set(q.questionNo, {
        subjectId: q.subjectId,
        topic: q.topic,
        correctOption: q.correctOption,
      });
    }

    // ── 2. Walk every user's already-saved test answers ─────────────────
    // NOTE: pulls the full 2027users tree once. Fine for small/medium user
    // counts; if this ever times out on a much larger base, this loop
    // should be changed to paginate by uid instead of one big read.
    const usersSnap = await adminDb.ref("2027users").once("value");
    if (!usersSnap.exists()) {
      return NextResponse.json({ success: true, usersProcessed: 0, usersUpdated: 0 });
    }

    const usersVal = usersSnap.val() as Record<string, any>;
    const uids = Object.keys(usersVal);

    let usersUpdated = 0;

    await runWithConcurrency(uids, 15, async (uid) => {
      const userTests = usersVal[uid]?.progress?.tests;
      if (!userTests) return;

      const tally: Record<number, { correct: number; total: number }> = {};

      for (const testIdStr of Object.keys(userTests)) {
        const entry = userTests[testIdStr];
        if (!entry || entry.status !== "completed" || !entry.answers) continue;

        const testId = Number(testIdStr);
        const qMap = questionsByTest.get(testId);
        if (!qMap) continue;

        for (const questionNoStr of Object.keys(entry.answers)) {
          const meta = qMap.get(Number(questionNoStr));
          if (!meta || !meta.topic) continue;

          const subjectId = meta.subjectId ?? testSubject.get(testId);
          if (!subjectId) continue;
          const chapterMap = chapterLookup.get(String(subjectId));
          if (!chapterMap) continue;

          const chapterId = chapterMap.get(normalize(meta.topic));
          if (!chapterId) continue;

          if (!tally[chapterId]) tally[chapterId] = { correct: 0, total: 0 };
          tally[chapterId].total++;
          if (entry.answers[questionNoStr] === meta.correctOption) {
            tally[chapterId].correct++;
          }
        }
      }

      // Full overwrite (not increment) — makes this endpoint safe to re-run
      // anytime as a "resync" without double-counting.
      await adminDb.ref(`2027users/${uid}/progress/chapterStats`).set(tally);
      usersUpdated++;
    });

    return NextResponse.json({
      success: true,
      usersProcessed: uids.length,
      usersUpdated,
      chaptersConsidered: chapterRows.length,
    });
  } catch (err) {
    console.error("/api/admin/syllabus/backfill POST:", err);
    const message = err instanceof Error ? err.message : "Backfill failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
