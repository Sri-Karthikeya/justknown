import { NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { questions, tests } from "@/db/schema";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const [result] = await db.select({ total: count(questions.id) }).from(questions).innerJoin(tests, eq(questions.testId, tests.id)).where(eq(tests.isActive, true));
    return NextResponse.json({ questions: Number(result?.total || 0) }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("GET /api/stats error:", error);
    return NextResponse.json({ error: "Unable to load stats" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
