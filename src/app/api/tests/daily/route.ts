

export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from "next/server";
import { getOptionalUid, getVerifiedPlan } from "@/lib/get-verified-plan";
import { db } from "@/lib/db";
import { dailyScheduleBasic, dailySchedulePlus, dailySchedulePro, tests } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { format } from "date-fns";

const DAILY_TABLES = {
  basic: dailyScheduleBasic,
  plus: dailySchedulePlus,
  pro: dailySchedulePro,
} as const;

// Collapses a PlanType (now literally "free" | "basic" | "plus" | "pro")
// down to which schedule table it should read from. Mirrors getPlanTier()
// in src/types/index.ts — keep both in sync if you add a new plan tier.
function resolvePlanTier(plan: string | null): keyof typeof DAILY_TABLES {
  if (plan === "plus" || plan === "pro") return plan;
  return "basic"; // covers "free", "basic", and any unrecognized value
}

export async function GET(req: NextRequest) {
  try {
    const today = format(new Date(), "yyyy-MM-dd");
    const { searchParams } = new URL(req.url);
    const branch = searchParams.get("branch") || null;
    const tier = resolvePlanTier(await getVerifiedPlan(await getOptionalUid(req)));
    const table = DAILY_TABLES[tier];

    const rows = await db
      .select({ testId: table.testId, branchId: table.branchId })
      .from(table)
      .where(
        branch
          ? and(eq(table.scheduledDate, today), eq(table.branchId, branch))
          : eq(table.scheduledDate, today)
      )
      .limit(1);

    const match = rows[0];
    if (!match?.testId) return NextResponse.json({ test: null });

    const [test] = await db.select().from(tests).where(eq(tests.id, match.testId)).limit(1);
    return NextResponse.json({ test: test || null });
  } catch (err) {
    console.error("GET /api/tests/daily:", err);
    return NextResponse.json({ test: null });
  }
}
