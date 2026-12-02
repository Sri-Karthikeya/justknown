import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";

export async function POST(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const { challengeId, score, accuracy } = await req.json();
    if (!challengeId || score === undefined) return NextResponse.json({ error: "Missing fields" }, { status: 400 });

    const snap = await adminDb.ref(`2027challenges/${challengeId}`).get();
    if (!snap.exists()) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });

    const ch  = snap.val() as any;
    const now = Date.now();

    const isChallenger = ch.challengerUid === uid;
    const isChallenged = ch.challengedUid === uid;
    if (!isChallenger && !isChallenged) return NextResponse.json({ error: "Not part of this challenge" }, { status: 403 });

    // ── Challenger submitting first ──────────────────────────────────────
    if (isChallenger && !ch.challengerDone) {
      await adminDb.ref(`2027challenges/${challengeId}`).update({
        challengerDone: true, challengerScore: score, challengerAccuracy: accuracy ?? score,
        status: "waiting_response", challengerDoneAt: now,
      });

      // Notify opponent — give them accept/decline choice
      await adminDb.ref(`2027users/${ch.challengedUid}/notifications`).push({
        type: "challenge_invite", title: "⚔️ You've been challenged!",
        message: `${ch.challengerName} challenged you to "${ch.testTitle}". Accept or decline within 48h — no response = they win.`,
        challengeId, testId: ch.testId, createdAt: now, read: false, action: "respond",
      });

      return NextResponse.json({ success: true, status: "waiting_response" });
    }

    // ── Challenged submitting after accepting ────────────────────────────
    if (isChallenged && !ch.challengedDone) {
      const cScore = ch.challengerScore ?? 0;
      const dScore = score;
      const challengerWins = cScore > dScore;

      const winnerUid  = challengerWins ? ch.challengerUid : ch.challengedUid;
      const winnerName = challengerWins ? ch.challengerName : ch.challengedName;
      const loserUid   = challengerWins ? ch.challengedUid : ch.challengerUid;
      const loserName  = challengerWins ? ch.challengedName : ch.challengerName;

      await adminDb.ref(`2027challenges/${challengeId}`).update({
        challengedDone: true, challengedScore: dScore, challengedAccuracy: accuracy ?? dScore,
        status: "completed", challengedDoneAt: now, winnerUid, winnerName, settledAt: now,
      });

      await Promise.all([
        adminDb.ref(`2027users/${winnerUid}/notifications`).push({
          type: "challenge_result", title: "🏆 You won the battle!",
          message: `You beat ${loserName} on "${ch.testTitle}" — ${winnerUid === ch.challengerUid ? cScore : dScore}% vs ${winnerUid === ch.challengerUid ? dScore : cScore}%`,
          challengeId, createdAt: now, read: false,
        }),
        adminDb.ref(`2027users/${loserUid}/notifications`).push({
          type: "challenge_result", title: "😔 You lost this one",
          message: `${winnerName} beat you on "${ch.testTitle}" — ${loserUid === ch.challengerUid ? cScore : dScore}% vs ${loserUid === ch.challengerUid ? dScore : cScore}%`,
          challengeId, createdAt: now, read: false,
        }),
      ]);

      return NextResponse.json({ success: true, status: "completed", winnerUid, winnerName });
    }

    return NextResponse.json({ success: true, status: ch.status, message: "Already recorded" });
  } catch (err) {
    console.error("POST /api/challenge/complete:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}