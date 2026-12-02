import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";
import { getVerifiedPlan } from "@/lib/get-verified-plan";
import { accessiblePlansFor } from "@/lib/plan-access";
import { db } from "@/lib/db";
import { questions, tests, testPlanAccess, dailyScheduleBasic, dailySchedulePlus, dailySchedulePro, syllabusChapters } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { format } from "date-fns";
import { ServerValue } from "firebase-admin/database"; // ← ADDED

const DAILY_TABLES = {
  basic: dailyScheduleBasic,
  plus: dailySchedulePlus,
  pro: dailySchedulePro,
} as const;
const SOLUTION_PLANS = ["plus", "pro"];

// Mirrors getPlanTier() in src/types/index.ts — keep both in sync.
function resolvePlanTier(plan: string | undefined | null): keyof typeof DAILY_TABLES {
  if (!plan) return "basic";
  if (plan.endsWith("_pro")) return "pro";
  if (plan.endsWith("_plus")) return "plus";
  return "basic";
}

export async function POST(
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
    const body = await req.json();
    const { answers, timeTaken } = body; // answers: { questionNo: "A" | "B" | "C" | "D" }

    // Fetch test + questions
    const [test] = await db.select().from(tests).where(eq(tests.id, testId)).limit(1);
    if (!test || !test.isActive) return NextResponse.json({ error: "Test not found" }, { status: 404 });

    if (!uid) {
      const accessRules = await db
        .select({ planType: testPlanAccess.planType })
        .from(testPlanAccess)
        .where(eq(testPlanAccess.testId, testId));
      const isFreeSample = accessRules.length === 0 || accessRules.some(rule => rule.planType === "free");
      if (!isFreeSample) {
        return NextResponse.json({ error: "Login required for this test" }, { status: 401 });
      }
    }

    // Verify access for logged-in users too. The plan is read only from
    // Firebase and getVerifiedPlan fails closed to free on lookup errors.
    const verifiedPlan = await getVerifiedPlan(uid);
    if (uid) {
      const accessRules = await db
        .select({ planType: testPlanAccess.planType })
        .from(testPlanAccess)
        .where(eq(testPlanAccess.testId, testId));
      const requiredPlans = accessRules.map((rule) => rule.planType);
      const hasAccess = requiredPlans.length === 0 ||
        requiredPlans.some((plan) => accessiblePlansFor(verifiedPlan).includes(plan));

      if (!hasAccess) {
        return NextResponse.json({ error: "Your plan does not include this test" }, { status: 403 });
      }
    }

    const qs = await db.select().from(questions).where(eq(questions.testId, testId));
    if (qs.length === 0) {
      return NextResponse.json({ error: "This test has no questions yet" }, { status: 400 });
    }

    // Calculate results
    let correct = 0, incorrect = 0, unattempted = 0;
    const subjectWise: Record<string, { correct: number; total: number }> = {};

    for (const q of qs) {
      const topic = q.topic || "General";
      if (!subjectWise[topic]) subjectWise[topic] = { correct: 0, total: 0 };
      subjectWise[topic].total++;

      const userAns = answers[q.questionNo];
      if (!userAns) { unattempted++; continue; }
      if (userAns === q.correctOption) {
        correct++;
        subjectWise[topic].correct++;
      } else {
        incorrect++;
      }
    }

    // Chapter-wise tally (for /syllabus proficiency). Matches each question's
    // free-text `topic` against syllabus_chapters.name for this test's subject
    // — same idea as subjectWise above, just resolved to a chapterId so it can
    // be accumulated across tests in Firebase. Untagged/unmatched topics are
    // simply skipped (no chapter exists yet for them), never an error.
    const chapterTally: Record<number, { correct: number; total: number }> = {};
    try {
      const chapterRows = await db
        .select({ id: syllabusChapters.id, name: syllabusChapters.name, subjectId: syllabusChapters.subjectId })
        .from(syllabusChapters)
        .where(eq(syllabusChapters.isActive, true));

      const chapterLookup = new Map<string, Map<string, number>>();
      for (const chapter of chapterRows) {
        const subjectKey = String(chapter.subjectId);
        if (!chapterLookup.has(subjectKey)) chapterLookup.set(subjectKey, new Map());
        chapterLookup.get(subjectKey)!.set(chapter.name.trim().toLowerCase(), chapter.id);
      }

      for (const q of qs) {
        const questionSubjectId = q.subjectId ?? test.subjectId;
        if (!questionSubjectId || !q.topic) continue;

        const chapterMap = chapterLookup.get(String(questionSubjectId));
        if (!chapterMap) continue;
        const chapterId = chapterMap.get(q.topic.trim().toLowerCase());
        if (!chapterId) continue;

        if (!chapterTally[chapterId]) chapterTally[chapterId] = { correct: 0, total: 0 };
        chapterTally[chapterId].total++;
        if (answers[q.questionNo] === q.correctOption) {
          chapterTally[chapterId].correct++;
        }
      }
    } catch (chapterErr) {
      // Chapter lookup failing should never block a test submission.
      console.warn("Chapter tally skipped:", chapterErr);
    }

    const totalQ = qs.length;
    const score = Math.round((correct / totalQ) * 100);
    const accuracy = totalQ - unattempted > 0
      ? Math.round((correct / (totalQ - unattempted)) * 100)
      : 0;

    const result = {
      testId,
      score,
      totalQuestions: totalQ,
      correct,
      incorrect,
      unattempted,
      accuracy,
      timeTaken: timeTaken || 0,
      completedAt: Date.now(),
      subjectWise,
      answers,
    };

    const buildReviewQuestions = (hasSolutions: boolean) => qs.map(q => ({
      id: q.id,
      testId: q.testId,
      questionNo: q.questionNo,
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctOption: q.correctOption,
      topic: q.topic,
      difficulty: q.difficulty,
      imageUrl: q.imageUrl,
      solution: hasSolutions ? q.solution : null,
    }));

    let hasSolutions = false;

    if (!uid) {
      // Guest submit — only increment normal count, no unique tracking
      await adminDb.ref("2027/count/normal").set(ServerValue.increment(1));
      return NextResponse.json({ result, reviewQuestions: buildReviewQuestions(hasSolutions) });
    }

    // Get user profile for leaderboard
    const profileSnap = await adminDb.ref(`2027users/${uid}/profile`).get();
    const profile = profileSnap.val();

    // Reuse the already verified plan for solution and schedule gating.
    const userPlanType = verifiedPlan;
    hasSolutions = SOLUTION_PLANS.includes(userPlanType);
    const planTier = resolvePlanTier(userPlanType);

    // ── Check BEFORE saving — was this test already completed? ──
    const existingSnap = await adminDb
      .ref(`2027users/${uid}/progress/tests/${testId}/status`)
      .once("value");
    const alreadyCompleted = existingSnap.val() === "completed";
    // ────────────────────────────────────────────────────────────

    // Save progress to Firebase
    const today = format(new Date(), "yyyy-MM-dd");
    const now = Date.now();

    await adminDb.ref(`2027users/${uid}/progress/tests/${testId}`).set({
      status: "completed",
      score,
      accuracy,
      timeTaken,
      completedAt: now,
      answers,
    });

    // ── Chapter proficiency — accumulate into the running tally ────────
    // (See /api/admin/syllabus/backfill for how old tests get folded in.)
    if (Object.keys(chapterTally).length > 0) {
      try {
        const chapterUpdates: Record<string, unknown> = {};
        for (const [chapterId, tally] of Object.entries(chapterTally)) {
          chapterUpdates[`progress/chapterStats/${chapterId}/correct`] = ServerValue.increment(tally.correct);
          chapterUpdates[`progress/chapterStats/${chapterId}/total`] = ServerValue.increment(tally.total);
          chapterUpdates[`progress/chapterStats/${chapterId}/lastAttemptAt`] = now;
        }
        await adminDb.ref(`2027users/${uid}`).update(chapterUpdates);
      } catch (chapterWriteErr) {
        console.warn("Chapter stats write skipped:", chapterWriteErr);
      }
    }
    // ─────────────────────────────────────────────────────────────────

    // ── Count tracking ────────────────────────────────────────
    await adminDb.ref("2027/count/normal").set(ServerValue.increment(1));
    if (!alreadyCompleted) {
      await adminDb.ref("2027/count/unique").set(ServerValue.increment(1));
    }
    // ─────────────────────────────────────────────────────────

    // Check if this is the daily test → update streak
    // Reads the Postgres table matching the user's own plan tier — a Basic
    // user's streak only advances on the Basic daily test, a Plus user's only
    // on the Plus daily test, etc. Wrapped in try-catch so a query hiccup
    // never fails the whole submit.
    try {
      const table = DAILY_TABLES[planTier];
      const [scheduled] = await db
        .select({ testId: table.testId })
        .from(table)
        .where(
          profile?.branch
            ? and(eq(table.scheduledDate, today), eq(table.branchId, profile.branch))
            : eq(table.scheduledDate, today)
        )
        .limit(1);

      if (scheduled?.testId === testId) {
        await adminDb.ref(`2027users/${uid}/progress/daily/${today}`).set({
          testId,
          completed: true,
          score,
          completedAt: now,
        });
        await updateStreak(uid, today);
      }
    } catch (dailyErr) {
      // Daily schedule check failed — submit still succeeds
      console.warn("Daily schedule check skipped:", dailyErr);
    }

    // Update leaderboard
    const weekStr = getWeekString();
    const lbEntry = {
      name: profile?.name || "Student",
      score,
      accuracy,
      branch: profile?.branch || "CME",
      iconId: profile?.iconId || 0,
      completedAt: now,
    };
    await adminDb.ref(`2027leaderboard/daily/${today}/${uid}`).set(lbEntry);
    await adminDb.ref(`2027leaderboard/weekly/${weekStr}/${uid}`).set(lbEntry);

    // Update all-time (only if better score)
    const allTimeSnap = await adminDb.ref(`2027leaderboard/allTime/${uid}`).get();
    const existing = allTimeSnap.exists() ? allTimeSnap.val() : null;
    if (!existing || accuracy > (existing.avgAccuracy || 0)) {
      await adminDb.ref(`2027leaderboard/allTime/${uid}`).update({
        ...lbEntry,
        avgAccuracy: accuracy,
        totalTests: (existing?.totalTests || 0) + 1,
      });
    } else {
      await adminDb.ref(`2027leaderboard/allTime/${uid}/totalTests`).set(
        (existing?.totalTests || 0) + 1
      );
    }

    // Handle challenge completion if this was a challenge test
    // Handle challenge completion
    const challengeId = new URL(req.url).searchParams.get("challenge");
    if (challengeId && uid) {
      try {
        const chSnap = await adminDb.ref(`2027challenges/${challengeId}`).get();
        if (chSnap.exists()) {
          const ch = chSnap.val();
          const isChallenger = ch.challengerUid === uid;
          const isChallenged = ch.challengedUid === uid;
          const now2 = Date.now();

          if (isChallenger && !ch.challengerDone) {
            // Challenger submitting — notify opponent to accept/decline
            await adminDb.ref(`2027challenges/${challengeId}`).update({
              challengerDone: true, challengerScore: score, challengerAccuracy: accuracy,
              status: "waiting_response", challengerDoneAt: now2,
            });
            await adminDb.ref(`2027users/${ch.challengedUid}/notifications`).push({
              type: "challenge_invite", title: "⚔️ You've been challenged!",
              message: `${ch.challengerName} challenged you to "${ch.testTitle}". Accept or decline within 48h — no response = they win.`,
              challengeId, testId: ch.testId, createdAt: now2, read: false, action: "respond",
            });

          } else if (isChallenged && !ch.challengedDone && ch.status === "accepted") {
            // Opponent submitting after accepting — determine winner
            const cScore = ch.challengerScore ?? 0;
            const challengerWins = cScore > score;
            const winnerUid = challengerWins ? ch.challengerUid : ch.challengedUid;
            const winnerName = challengerWins ? ch.challengerName : ch.challengedName;
            const loserUid = challengerWins ? ch.challengedUid : ch.challengerUid;
            const loserName = challengerWins ? ch.challengedName : ch.challengerName;

            await adminDb.ref(`2027challenges/${challengeId}`).update({
              challengedDone: true, challengedScore: score, challengedAccuracy: accuracy,
              status: "completed", challengedDoneAt: now2, winnerUid, winnerName, settledAt: now2,
            });
            await Promise.all([
              adminDb.ref(`2027users/${winnerUid}/notifications`).push({
                type: "challenge_result", title: "🏆 You won the battle!",
                message: `You beat ${loserName} on "${ch.testTitle}" — ${winnerUid === ch.challengerUid ? cScore : score}% vs ${winnerUid === ch.challengerUid ? score : cScore}%`,
                challengeId, createdAt: now2, read: false,
              }),
              adminDb.ref(`2027users/${loserUid}/notifications`).push({
                type: "challenge_result", title: "😔 You lost this one",
                message: `${winnerName} beat you on "${ch.testTitle}" — your ${loserUid === ch.challengerUid ? cScore : score}% vs their ${loserUid === ch.challengerUid ? score : cScore}%`,
                challengeId, createdAt: now2, read: false,
              }),
            ]);
          }
        }
      } catch (chErr) {
        console.warn("Challenge update failed:", chErr);
      }
    }

    // Clear in-progress state
    await adminDb.ref(`2027users/${uid}/progress/tests/${testId}/inProgress`).remove();

    return NextResponse.json({ result, reviewQuestions: buildReviewQuestions(hasSolutions) });
  } catch (err) {
    console.error("POST /api/tests/[id]/submit:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

async function updateStreak(uid: string, today: string) {
  const streakSnap = await adminDb.ref(`2027users/${uid}/streak`).get();
  const streak = streakSnap.exists() ? streakSnap.val() : { current: 0, best: 0, lastCompletedDate: null, history: {} };

  const last = streak.lastCompletedDate;
  const yesterday = format(new Date(Date.now() - 86400000), "yyyy-MM-dd");

  let newCurrent: number;
  if (last === today) return; // Already done today
  if (last === yesterday) {
    newCurrent = (streak.current || 0) + 1;
  } else {
    newCurrent = 1; // Streak broken
  }

  const newBest = Math.max(streak.best || 0, newCurrent);
  await adminDb.ref(`2027users/${uid}/streak`).update({
    current: newCurrent,
    best: newBest,
    lastCompletedDate: today,
    [`history/${today}`]: true,
  });
}

function getWeekString(): string {
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
  return format(monday, "yyyy-MM-dd");
}
