import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { questions, tests } from "@/db/schema";
import { eq, and, isNull, asc } from "drizzle-orm";

function checkAdmin(req: NextRequest) {
  return req.headers.get("x-admin-secret") === process.env.ADMIN_SECRET;
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/questions?testId=123
//      &topic=Atomic+Structure   (optional filter)
//      &difficulty=easy          (optional filter)
//      &noSolution=1             (optional: only questions with no solution)
// ─────────────────────────────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  if (!checkAdmin(req))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const testId = parseInt(searchParams.get("testId") || "0");
  if (!testId)
    return NextResponse.json({ error: "testId required" }, { status: 400 });

  const rows = await db
    .select()
    .from(questions)
    .where(eq(questions.testId, testId))
    .orderBy(asc(questions.questionNo));

  // Optional client-side filters applied server-side
  const topicFilter = searchParams.get("topic");
  const diffFilter  = searchParams.get("difficulty");
  const noSolution  = searchParams.get("noSolution") === "1";

  let result = rows;
  if (topicFilter)  result = result.filter(q => q.topic === topicFilter);
  if (diffFilter)   result = result.filter(q => q.difficulty === diffFilter);
  if (noSolution)   result = result.filter(q => !q.solution);

  return NextResponse.json({ questions: result, total: result.length });
}

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/admin/questions
// Body: { id: number, updates: { questionText?, optionA?, ..., solution?, topic?, difficulty?, imageUrl? } }
// ─────────────────────────────────────────────────────────────────────────────
export async function PATCH(req: NextRequest) {
  if (!checkAdmin(req))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, updates } = await req.json();
  if (!id || !updates)
    return NextResponse.json({ error: "id and updates required" }, { status: 400 });

  // Whitelist only editable fields to prevent injection
  const allowed = [
    "questionText", "optionA", "optionB", "optionC", "optionD",
    "correctOption", "solution", "topic", "difficulty", "imageUrl",
  ];
  const safe: Record<string, any> = {};
  for (const key of allowed) {
    if (key in updates) safe[key] = updates[key] ?? null;
  }

  if (Object.keys(safe).length === 0)
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });

  await db.update(questions).set(safe).where(eq(questions.id, id));
  return NextResponse.json({ success: true });
}

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/admin/questions?id=123
// ─────────────────────────────────────────────────────────────────────────────
export async function DELETE(req: NextRequest) {
  if (!checkAdmin(req))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = parseInt(searchParams.get("id") || "0");
  if (!id)
    return NextResponse.json({ error: "id required" }, { status: 400 });

  await db.delete(questions).where(eq(questions.id, id));
  return NextResponse.json({ success: true });
}