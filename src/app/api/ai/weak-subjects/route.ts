export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";
import { db } from "@/lib/db";
import { questions, tests } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ subjects: [] });
    const { uid } = await verifyIdToken(token);

    // Get all completed test results
    const progressSnap = await adminDb.ref(`2027users/${uid}/progress/tests`).get();
    if (!progressSnap.exists()) return NextResponse.json({ subjects: [] });

    const allProgress = progressSnap.val() as Record<string, any>;
    const completedTests = Object.entries(allProgress)
      .filter(([, p]) => p.status === "completed" && p.answers)
      .slice(-20); // last 20 tests

    if (completedTests.length === 0) return NextResponse.json({ subjects: [] });

    // Aggregate topic-wise performance
    const topicStats: Record<string, { correct: number; total: number }> = {};

    for (const [testId, progress] of completedTests) {
      try {
        const qs = await db.select({
          questionNo: questions.questionNo,
          correctOption: questions.correctOption,
          topic: questions.topic,
        }).from(questions).where(eq(questions.testId, parseInt(testId)));

        for (const q of qs) {
          const topic = q.topic || "General";
          if (!topicStats[topic]) topicStats[topic] = { correct: 0, total: 0 };
          topicStats[topic].total++;
          const userAnswer = progress.answers?.[q.questionNo];
          if (userAnswer === q.correctOption) topicStats[topic].correct++;
        }
      } catch {}
    }

    // Calculate accuracy per topic
    const subjects = Object.entries(topicStats)
      .filter(([, s]) => s.total >= 3) // At least 3 questions
      .map(([name, s]) => ({
        name,
        accuracy: Math.round((s.correct / s.total) * 100),
        total: s.total,
        correct: s.correct,
      }))
      .sort((a, b) => a.accuracy - b.accuracy) // Weakest first
      .slice(0, 8);

    return NextResponse.json({ subjects });
  } catch (err) {
    console.error("/api/ai/weak-subjects:", err);
    return NextResponse.json({ subjects: [] });
  }
}