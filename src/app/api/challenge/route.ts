
import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";
import { db } from "@/lib/db";
import { tests } from "@/db/schema";
import { and, eq } from "drizzle-orm";

async function pickRandomTest(branchId: string) {
  const available = await db
    .select({ id: tests.id, title: tests.title, totalQuestions: tests.totalQuestions })
    .from(tests)
    .where(and(eq(tests.branchId, branchId), eq(tests.isActive, true)));
  if (!available.length) return null;
  return available[Math.floor(Math.random() * available.length)];
}

// ── Check + settle expired challenges ────────────────────────────────────────
async function settleExpiredChallenges(uid: string, challenges: any[]) {
  const now = Date.now();
  for (const ch of challenges) {
    if (ch.status !== "waiting_response" && ch.status !== "accepted") continue;
    if (ch.expiresAt > now) continue; // this is correct, keep it

    // Expired — challenger wins
    const updates: Record<string, any> = {
      status: "expired",
      winnerUid: ch.challengerUid,
      winnerName: ch.challengerName,
      settledAt: now,
    };
    await adminDb.ref(`2027challenges/${ch.id}`).update(updates);

    // Notify both
    await Promise.all([
      adminDb.ref(`2027users/${ch.challengerUid}/notifications`).push({
        type: "challenge_result", title: "🏆 You won!",
        message: `${ch.challengedName} didn't respond in time. You win "${ch.testTitle}"!`,
        challengeId: ch.id, createdAt: now, read: false,
      }),
      adminDb.ref(`2027users/${ch.challengedUid}/notifications`).push({
        type: "challenge_result", title: "⏰ Challenge expired",
        message: `You didn't respond to ${ch.challengerName}'s challenge in time. They win.`,
        challengeId: ch.id, createdAt: now, read: false,
      }),
    ]);
  }
}

export async function GET(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const snap = await adminDb.ref("2027challenges")
      .orderByChild("createdAt")
      .limitToLast(50)
      .get();

    if (!snap.exists()) return NextResponse.json({ challenges: [] });

    const all = snap.val() as Record<string, any>;
    const myChallenges = Object.entries(all)
      .filter(([, ch]) => ch.challengerUid === uid || ch.challengedUid === uid)
      .map(([id, ch]) => ({ id, ...ch }))
      .sort((a, b) => b.createdAt - a.createdAt);

    // Auto-settle expired ones in background
    await settleExpiredChallenges(uid, myChallenges).catch(() => { });

    return NextResponse.json({ challenges: myChallenges });
  } catch (err) {
    console.error("GET /api/challenge:", err);
    return NextResponse.json({ challenges: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const { challengedUid } = await req.json();
    if (!challengedUid) return NextResponse.json({ error: "Missing challengedUid" }, { status: 400 });
    if (challengedUid === uid) return NextResponse.json({ error: "Cannot challenge yourself" }, { status: 400 });

    const [challengerSnap, challengedSnap, profileSnap] = await Promise.all([
      adminDb.ref(`2027users/${uid}/profile`).get(),
      adminDb.ref(`2027users/${challengedUid}/profile`).get(),
      adminDb.ref(`2027users/${uid}/profile`).get(),
    ]);

    if (!challengedSnap.exists()) return NextResponse.json({ error: "Opponent not found" }, { status: 404 });

    const myProfile = challengerSnap.val() || {};
    const oppProfile = challengedSnap.val() || {};

    const test = await pickRandomTest(myProfile.branch || "CME")
      ?? await pickRandomTest(oppProfile.branch || "CME");
    if (!test) return NextResponse.json({ error: "No tests available" }, { status: 404 });

    const now = Date.now();
    const challengeKey = adminDb.ref("2027challenges").push().key!;
    const expiresAt = now + 48 * 60 * 60 * 1000;

    await adminDb.ref(`2027challenges/${challengeKey}`).set({
      challengerUid: uid,
      challengerName: myProfile.name || "Student",
      challengerIconId: myProfile.iconId ?? 0,
      challengerColorId: myProfile.colorId ?? 0,
      challengedUid,
      challengedName: oppProfile.name || "Student",
      challengedIconId: oppProfile.iconId ?? 0,
      challengedColorId: oppProfile.colorId ?? 0,
      testId: test.id,
      testTitle: test.title,
      totalQuestions: test.totalQuestions,
      status: "active",
      challengerDone: false,
      challengerScore: null,
      challengedDone: false,
      challengedScore: null,
      winnerUid: null,
      winnerName: null,
      createdAt: now,
      expiresAt,
      type: "direct",
    });

    return NextResponse.json({
      success: true,
      challengeId: challengeKey,
      testId: test.id,
      testTitle: test.title,
    });
  } catch (err) {
    console.error("POST /api/challenge:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}