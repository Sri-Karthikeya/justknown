import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";

export async function GET(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const [markedSnap, statsSnap] = await Promise.all([
      adminDb.ref(`2027users/${uid}/progress/syllabus`).get(),
      adminDb.ref(`2027users/${uid}/progress/chapterStats`).get(),
    ]);

    return NextResponse.json({
      marked: markedSnap.exists() ? markedSnap.val() : {},
      stats: statsSnap.exists() ? statsSnap.val() : {},
    });
  } catch (err) {
    console.error("GET /api/syllabus/progress:", err);
    return NextResponse.json({ error: "Failed to load progress" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const body = await req.json();
    const chapterId = Number(body.chapterId);
    const done = !!body.done;
    if (!chapterId) return NextResponse.json({ error: "chapterId required" }, { status: 400 });

    if (done) {
      await adminDb.ref(`2027users/${uid}/progress/syllabus/${chapterId}`).set(true);
    } else {
      await adminDb.ref(`2027users/${uid}/progress/syllabus/${chapterId}`).remove();
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("POST /api/syllabus/progress:", err);
    return NextResponse.json({ error: "Failed to save progress" }, { status: 500 });
  }
}