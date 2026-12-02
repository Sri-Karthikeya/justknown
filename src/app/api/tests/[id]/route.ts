

import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";
import { getVerifiedPlan } from "@/lib/get-verified-plan";
import { accessiblePlansFor } from "@/lib/plan-access";
import { db } from "@/lib/db";
import { tests, questions, testPlanAccess } from "@/db/schema";
import { eq } from "drizzle-orm";

const PLAN_ORDER = ["free","basic","plus","pro"];
const SOLUTION_PLANS = ["plus","pro"];

// A test is tagged with an exact whitelist of plans (see /api/tests for the
// full explanation). A user can always open their own plan's tests plus any
// test tagged "free" — regardless of which paid plan they're on.
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    let uid: string | null = null;
    if (token) {
      const decoded = await verifyIdToken(token);
      uid = decoded.uid;
    }

    const testId = parseInt(params.id);
    const userPlan = await getVerifiedPlan(uid);

    // Fetch test
    const [test] = await db.select().from(tests).where(eq(tests.id, testId)).limit(1);
    if (!test || !test.isActive) {
      return NextResponse.json({ error: "Test not found" }, { status: 404 });
    }

    // Check access
    const accessRules = await db
      .select({ planType: testPlanAccess.planType })
      .from(testPlanAccess)
      .where(eq(testPlanAccess.testId, testId));

    const requiredPlans = accessRules.map(r => r.planType);
    const userPlans = accessiblePlansFor(userPlan);
    const hasAccess = requiredPlans.length === 0 || requiredPlans.some(p => userPlans.includes(p));

    if (!hasAccess) {
      const sorted = requiredPlans.sort((a, b) => PLAN_ORDER.indexOf(a) - PLAN_ORDER.indexOf(b));
      return NextResponse.json({ locked: true, requiredPlan: sorted[0] });
    }

    // Fetch questions
    const qs = await db
      .select()
      .from(questions)
      .where(eq(questions.testId, testId))
      .orderBy(questions.questionNo);

    // Never expose answer data while the test is in progress. Correct answers
    // and solutions are returned only by the submit endpoint after grading.
    const safeQuestions = qs.map(({ correctOption, solution, ...question }) => question);

    let progress: any = null;
    if (uid) {
      const progressSnap = await adminDb
        .ref(`2027users/${uid}/progress/tests/${testId}`)
        .get();
      progress = progressSnap.exists() ? progressSnap.val() : null;
    }

    return NextResponse.json({
      test,
      questions: safeQuestions,
      progress: progress?.status === "in_progress" ? progress : null,
    });
  } catch (err) {
    console.error("GET /api/tests/[id]:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
