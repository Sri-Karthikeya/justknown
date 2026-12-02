

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";
import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";
import { getVerifiedPlan } from "@/lib/get-verified-plan";
import { accessiblePlansFor } from "@/lib/plan-access";
import { db } from "@/lib/db";
import { tests, testPlanAccess, subjects } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";

// Reference order, used only to decide which plan to *display* as "required"
// on a locked card (cheapest/lowest tier first). Access itself is decided by
// exact whitelist match (see accessiblePlansFor) — not by this ordering.
const PLAN_ORDER = ["free","basic","plus","pro"];

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  "Pragma": "no-cache",
  "Expires": "0",
};

// Each test is tagged in `testPlanAccess` with the EXACT plan(s) an admin
// picked for it (e.g. a test can be tagged just "free", just "6m_basic",
// or several plans at once) — it is a whitelist, not a "minimum plan"
// hierarchy. So a user must always be able to see:
//   1. their own current plan's tests, and
//   2. "free" tests — no matter which paid plan they're on.
// Every other plan stays locked.
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const branch = searchParams.get("branch") || "CME";
    const limit = Math.min(parseInt(searchParams.get("limit") || "50"), 200);
    const testType = searchParams.get("type");
    const publicSamples = searchParams.get("public") === "1" || searchParams.get("sample") === "1";

    const token = extractToken(req.headers.get("authorization"));
    let uid: string | null = null;
    if (token) {
      const decoded = await verifyIdToken(token);
      uid = decoded.uid;
    } else if (!publicSamples) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
    }
    const userPlan = await getVerifiedPlan(uid);

    // Plans the user can access: their own plan + always "free"
    const accessiblePlans = accessiblePlansFor(userPlan);

    // Get all tests for this branch — JOIN subjects to get subjectName
    const allTests = await db
      .select({
        id: tests.id,
        title: tests.title,
        branchId: tests.branchId,
        subjectId: tests.subjectId,
        subjectName: subjects.name,
        testType: tests.testType,
        difficulty: tests.difficulty,
        totalQuestions: tests.totalQuestions,
        durationMinutes: tests.durationMinutes,
        year: tests.year,
        tags: tests.tags,
        isActive: tests.isActive,
        createdAt: tests.createdAt,
      })
      .from(tests)
      .leftJoin(subjects, eq(tests.subjectId, subjects.id))
      .where(
        and(
          eq(tests.branchId, branch),
          eq(tests.isActive, true),
          ...(testType ? [eq(tests.testType, testType)] : [])
        )
      )
      .limit(limit);

    // Get access rules for these test IDs
    const testIds = allTests.map(t => t.id);
    if (testIds.length === 0) {
      return NextResponse.json({ tests: [] }, { headers: NO_STORE_HEADERS });
    }

    const accessRules = await db
      .select({ testId: testPlanAccess.testId, planType: testPlanAccess.planType })
      .from(testPlanAccess)
      .where(inArray(testPlanAccess.testId, testIds));

    // Build a map: testId -> [plans that can access it]
    const accessMap: Record<number, string[]> = {};
    for (const rule of accessRules) {
      if (!accessMap[rule.testId]) accessMap[rule.testId] = [];
      accessMap[rule.testId].push(rule.planType);
    }

    // Get user's progress from Firebase — no caching, always fresh
    let userProgress: Record<string, any> = {};
    if (uid) {
      const progressSnap = await adminDb.ref(`2027users/${uid}/progress/tests`).once("value");
      userProgress = progressSnap.exists() ? progressSnap.val() : {};
    }

    // Merge access + progress info
    const enriched = allTests.map(test => {
      const testPlans = accessMap[test.id] || [];
      const isAccessible = testPlans.length === 0 ||
        testPlans.some(p => accessiblePlans.includes(p));

      let requiredPlan = "free";
      if (!isAccessible && testPlans.length > 0) {
        const sorted = testPlans.sort((a, b) => PLAN_ORDER.indexOf(a) - PLAN_ORDER.indexOf(b));
        requiredPlan = sorted[0];
      }

      const progress = userProgress[test.id];

      return {
        ...test,
        subjectName: test.subjectName || null,
        isLocked: !isAccessible,
        requiredPlan: isAccessible ? null : requiredPlan,
        userStatus: progress?.status || "not_started",
        userScore: progress?.score,
        userAccuracy: progress?.accuracy,
      };
    });

    const visibleTests = publicSamples
      ? enriched.filter(test => !test.isLocked)
      : enriched;

    // Sort: in-progress first, then not_started, then completed, then locked
    const order = { in_progress: 0, not_started: 1, completed: 2 };
    visibleTests.sort((a, b) => {
      if (a.isLocked !== b.isLocked) return a.isLocked ? 1 : -1;
      const ao = order[a.userStatus as keyof typeof order] ?? 1;
      const bo = order[b.userStatus as keyof typeof order] ?? 1;
      return ao - bo;
    });

    return NextResponse.json(
      { tests: visibleTests },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error("GET /api/tests error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
