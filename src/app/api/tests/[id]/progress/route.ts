// ── /api/tests/[id]/progress ────────────────────────────────────────────────
import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { uid } = await verifyIdToken(token);
    const body = await req.json();
    const { qStates, currentQuestion, timeRemaining } = body;

    await adminDb.ref(`2027users/${uid}/progress/tests/${params.id}`).update({
      status: "in_progress",
      qStates,
      currentQuestion,
      timeRemaining,
      lastSaved: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}