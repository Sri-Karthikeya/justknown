import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";

export async function POST(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const { challengeId, action } = await req.json();
    if (!challengeId || !["accept", "decline"].includes(action)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const snap = await adminDb.ref(`2027challenges/${challengeId}`).get();
    if (!snap.exists()) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });

    const ch  = snap.val() as any;
    const now = Date.now();

    if (ch.challengedUid !== uid) return NextResponse.json({ error: "Not your challenge" }, { status: 403 });
    if (ch.status !== "waiting_response") return NextResponse.json({ error: "Challenge is not awaiting response" }, { status: 400 });
    if (ch.expiresAt < now) return NextResponse.json({ error: "Challenge has expired" }, { status: 400 });

    // ── DECLINE ───────────────────────────────────────────────────────────
    if (action === "decline") {
      await adminDb.ref(`2027challenges/${challengeId}`).update({
        status:    "declined",
        winnerUid: ch.challengerUid,
        winnerName: ch.challengerName,
        settledAt: now,
      });

      // Only notify the challenger (per spec: "result is only shown to challenger")
      await adminDb.ref(`2027users/${ch.challengerUid}/notifications`).push({
        type:        "challenge_result",
        title:       "🏆 Opponent declined — you win!",
        message:     `${ch.challengedName} declined your challenge on "${ch.testTitle}". You win by default!`,
        challengeId,
        createdAt:   now,
        read:        false,
      });

      return NextResponse.json({ success: true, status: "declined" });
    }

    // ── ACCEPT ────────────────────────────────────────────────────────────
    await adminDb.ref(`2027challenges/${challengeId}`).update({
      status:    "accepted",
      acceptedAt: now,
    });

    return NextResponse.json({
      success:  true,
      status:   "accepted",
      testId:   ch.testId,
      testTitle: ch.testTitle,
    });
  } catch (err) {
    console.error("POST /api/challenge/respond:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}