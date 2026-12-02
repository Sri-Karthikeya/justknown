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

export async function POST(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const profileSnap = await adminDb.ref(`2027users/${uid}/profile`).get();
    const profile = profileSnap.val() || {};
    const challengerName = profile.name || "Student";
    const challengerBranch = profile.branch || "CME";
    const challengerIconId = profile.iconId ?? 0;
    const challengerColorId = profile.colorId ?? 0;

    // ── Find a random active user from Firebase presence ────────────────
    // const usersSnap = await adminDb.ref("2027users")
    //   .orderByChild("presence/lastSeen")
    //   .startAt(Date.now() - 7 * 24 * 60 * 60 * 1000) // active in last 7 days
    //   .limitToLast(200)
    //   .get();
    // REPLACE WITH:
    const usersSnap = await adminDb.ref("2027users").get();

    if (!usersSnap.exists()) {
      return NextResponse.json({ success: false, noOpponents: true, message: "No active users found yet." });
    }

    const now = Date.now();
    const candidates: any[] = [];
    usersSnap.forEach((child) => {
      if (child.key === uid) return; // skip self
      const u = child.val();
      const p = u?.profile || {};
      if (!p.name) return; // skip incomplete profiles
      candidates.push({
        uid: child.key,
        name: p.name,
        branch: p.branch || "CME",
        iconId: p.iconId ?? 0,
        colorId: p.colorId ?? 0,
      });
    });

    if (!candidates.length) {
      return NextResponse.json({ success: false, noOpponents: true, message: "No opponents available right now." });
    }

    // Prefer same branch, fallback to any
    const sameBranch = candidates.filter(c => c.branch === challengerBranch);
    const pool = sameBranch.length > 0 ? sameBranch : candidates;
    const opponent = pool[Math.floor(Math.random() * pool.length)];

    // ── Pick random test ─────────────────────────────────────────────────
    const test = await pickRandomTest(challengerBranch)
      ?? await pickRandomTest(opponent.branch);
    if (!test) return NextResponse.json({ error: "No tests available for your branch" }, { status: 404 });

    // ── Create challenge ─────────────────────────────────────────────────
    const challengeKey = adminDb.ref("2027challenges").push().key!;
    const expiresAt = now + 48 * 60 * 60 * 1000; // opponent has 48h to respond

    await adminDb.ref(`2027challenges/${challengeKey}`).set({
      challengerUid: uid,
      challengerName,
      challengerIconId,
      challengerColorId,
      challengedUid: opponent.uid,
      challengedName: opponent.name,
      challengedIconId: opponent.iconId,
      challengedColorId: opponent.colorId,
      testId: test.id,
      testTitle: test.title,
      totalQuestions: test.totalQuestions,
      status: "active",          // challenger can take test right now
      challengerDone: false,
      challengerScore: null,
      challengedDone: false,
      challengedScore: null,
      winnerUid: null,
      winnerName: null,
      createdAt: now,
      expiresAt,
      type: "auto_match",
    });

    return NextResponse.json({
      success: true,
      matched: true,
      opponentName: opponent.name,
      opponentIconId: opponent.iconId,
      opponentColorId: opponent.colorId,
      challengeId: challengeKey,
      testId: test.id,
      testTitle: test.title,
      expiresAt,
    });
  } catch (err) {
    console.error("POST /api/challenge/auto-match:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}