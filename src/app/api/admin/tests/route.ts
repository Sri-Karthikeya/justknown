
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { tests, testPlanAccess, adminLogs, syllabusChapters } from "@/db/schema";
import { eq, desc, inArray, and } from "drizzle-orm";

function isAdmin(req: NextRequest) {
  return req.headers.get("x-admin-secret") === process.env.ADMIN_SECRET;
}

export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { searchParams } = new URL(req.url);
    const branch = searchParams.get("branch") || "CME";
    const limit = Math.min(parseInt(searchParams.get("limit") || "200"), 500);
    const rows = await db
      .select()
      .from(tests)
      .where(eq(tests.branchId, branch))
      .orderBy(desc(tests.id))
      .limit(limit);

    // Attach each test's current plan access so the admin panel's plan chips
    // reflect reality instead of going stale after a PATCH.
    const testIds = rows.map((r) => r.id);
    let plansByTest: Record<number, string[]> = {};
    if (testIds.length) {
      const planRows = await db
        .select()
        .from(testPlanAccess)
        .where(inArray(testPlanAccess.testId, testIds));
      for (const pr of planRows) {
        (plansByTest[pr.testId] ??= []).push(pr.planType);
      }
    }
    const withPlans = rows.map((r) => ({ ...r, plans: plansByTest[r.id] || [] }));
    return NextResponse.json({ tests: withPlans });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const { title, branchId, subjectId, testType, difficulty, totalQuestions, durationMinutes, year, tags, plans } = body;
    if (!title || !branchId || !testType) {
      return NextResponse.json({ error: "title, branchId, testType required" }, { status: 400 });
    }
    // Insert test
    const [inserted] = await db.insert(tests).values({
      title, branchId, subjectId: subjectId || null,
      testType, difficulty: difficulty || "mixed",
      totalQuestions: totalQuestions || 75,
      durationMinutes: durationMinutes || 60,
      year: year || null, tags: tags || [],
      isActive: true,
    }).returning({ id: tests.id });

    // Insert plan access rows
    if (plans && plans.length > 0) {
      await db.insert(testPlanAccess).values(
        plans.map((p: string) => ({ testId: inserted.id, planType: p }))
      ).onConflictDoNothing();
    }

    // Log
    await db.insert(adminLogs).values({
      adminUid: "admin_panel",
      action: "test_created",
      metadata: JSON.stringify({ testId: inserted.id, title, branchId }),
    });

    return NextResponse.json({ success: true, testId: inserted.id });
  } catch (err: any) {
    console.error("/api/admin/tests POST:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/admin/tests
// Body: { testId, ...anyOf(branchId, testType, difficulty, durationMinutes,
//         totalQuestions, year, tags, isActive, plans) }
//
// Previously this only ever persisted testType/isActive — every other field
// the admin panel's spreadsheet-style editor and bulk-edit bar offered
// (branch, difficulty, duration, plans) was silently accepted by the UI but
// never actually written here. Fixed: every field the panel can send is now
// handled, and `plans` (array of plan keys) replaces the test's rows in
// test_plan_access rather than being ignored.
// ─────────────────────────────────────────────────────────────────────────────
export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const testId = Number(body.id ?? body.testId);
    if (!Number.isSafeInteger(testId) || testId <= 0) return NextResponse.json({ error: "testId required" }, { status: 400 });

    const updates: Record<string, any> = {};
    if (body.isActive !== undefined) updates.isActive = body.isActive;
    if (body.testType !== undefined) updates.testType = body.testType;
    if (body.branchId !== undefined) updates.branchId = body.branchId;
    if (body.difficulty !== undefined) updates.difficulty = body.difficulty;
    if (body.durationMinutes !== undefined) updates.durationMinutes = parseInt(body.durationMinutes) || undefined;
    if (body.totalQuestions !== undefined) updates.totalQuestions = parseInt(body.totalQuestions) || undefined;
    if (body.year !== undefined) updates.year = body.year === null ? null : parseInt(body.year) || null;
    if (body.tags !== undefined) updates.tags = Array.isArray(body.tags) ? body.tags : [];
    if (body.chapterId !== undefined) {
      if (body.chapterId !== null && (!Number.isSafeInteger(body.chapterId) || body.chapterId <= 0)) {
        return NextResponse.json({ error: "chapterId must be a positive integer or null" }, { status: 400 });
      }
      const [currentTest] = await db.select({ subjectId: tests.subjectId }).from(tests)
        .where(eq(tests.id, testId)).limit(1);
      if (!currentTest) return NextResponse.json({ error: "Test not found" }, { status: 404 });
      const targetSubjectId = currentTest.subjectId;
      if (body.chapterId !== null) {
        if (typeof targetSubjectId !== "number" || !Number.isSafeInteger(targetSubjectId) || targetSubjectId <= 0) {
          return NextResponse.json({ error: "Assign a subject before assigning a chapter" }, { status: 400 });
        }
        const [chapter] = await db.select({ id: syllabusChapters.id }).from(syllabusChapters)
          .where(and(eq(syllabusChapters.id, body.chapterId), eq(syllabusChapters.subjectId, targetSubjectId))).limit(1);
        if (!chapter) return NextResponse.json({ error: "Chapter must belong to the test subject" }, { status: 400 });
      }
      updates.chapterId = body.chapterId;
    }

    const hasFieldUpdates = Object.keys(updates).length > 0;
    const hasPlanUpdate = Array.isArray(body.plans);

    if (!hasFieldUpdates && !hasPlanUpdate) {
      return NextResponse.json({ error: "testId and at least one field required" }, { status: 400 });
    }

    if (hasFieldUpdates) {
      await db.update(tests).set(updates).where(eq(tests.id, testId));
    }

    if (hasPlanUpdate) {
      // Replace strategy: wipe existing plan-access rows for this test, then
      // insert whatever was sent (an empty array clears all access, which is
      // valid — it means "no plan currently grants this test").
      await db.delete(testPlanAccess).where(eq(testPlanAccess.testId, testId));
      const plans: string[] = body.plans.filter(Boolean);
      if (plans.length > 0) {
        await db.insert(testPlanAccess).values(
          plans.map((p: string) => ({ testId, planType: p }))
        ).onConflictDoNothing();
      }
    }

    await db.insert(adminLogs).values({
      adminUid: "admin_panel",
      action: "test_updated",
      targetUid: null,
      metadata: JSON.stringify({ testId, ...updates, ...(hasPlanUpdate ? { plans: body.plans } : {}) }),
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("/api/admin/tests PATCH:", err);
    return NextResponse.json({ error: err.message || "Failed to update test" }, { status: 500 });
  }
}
