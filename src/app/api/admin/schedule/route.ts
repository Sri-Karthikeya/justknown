
// ── /api/admin/schedule/route.ts ────────────────────────────────────────────
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  dailyScheduleBasic, dailySchedulePlus, dailySchedulePro,
  weeklySchedulePlus, weeklySchedulePro,
} from "@/db/schema";
import { eq, gte } from "drizzle-orm";
import { format, addDays } from "date-fns";

function isAdmin(req: NextRequest) {
  return req.headers.get("x-admin-secret") === process.env.ADMIN_SECRET;
}

const DAILY_TABLES = {
  basic: dailyScheduleBasic,
  plus: dailySchedulePlus,
  pro: dailySchedulePro,
} as const;

const WEEKLY_TABLES = {
  plus: weeklySchedulePlus,
  pro: weeklySchedulePro,
} as const;

type DailyPlan = keyof typeof DAILY_TABLES;
type WeeklyPlan = keyof typeof WEEKLY_TABLES;

export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { date, testId, branch, type, plan } = await req.json();
  if (!date || !testId) return NextResponse.json({ error: "date and testId required" }, { status: 400 });

  try {
    if (type === "daily") {
      const planKey = (plan || "basic") as DailyPlan;
      const table = DAILY_TABLES[planKey];
      if (!table) return NextResponse.json({ error: `Unknown daily plan "${plan}"` }, { status: 400 });

      await db.insert(table).values({
        testId, scheduledDate: date, branchId: branch || null,
      }).onConflictDoUpdate({
        target: [table.scheduledDate, table.branchId],
        set: { testId, branchId: branch || null },
      });
    } else {
      const planKey = (plan || "plus") as WeeklyPlan;
      const table = WEEKLY_TABLES[planKey];
      if (!table) return NextResponse.json({ error: `Unknown weekly plan "${plan}" (only plus/pro have weekly tests)` }, { status: 400 });

      // Weekly — find Monday of that week
      const d = new Date(date);
      const day = d.getDay();
      const monday = new Date(d);
      monday.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
      const weekStart = format(monday, "yyyy-MM-dd");

      await db.insert(table).values({
        testId, weekStart, branchId: branch || null,
      }).onConflictDoUpdate({
        target: [table.weekStart, table.branchId],
        set: { testId, branchId: branch || null },
      });
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const days = parseInt(searchParams.get("days") || "14");
  const type = searchParams.get("type") || "daily";
  const plan = searchParams.get("plan") || (type === "daily" ? "basic" : "plus");
  const today = format(new Date(), "yyyy-MM-dd");

  try {
    if (type === "daily") {
      const table = DAILY_TABLES[plan as DailyPlan];
      if (!table) return NextResponse.json({ error: `Unknown daily plan "${plan}"` }, { status: 400 });
      const rows = await db.select().from(table).where(gte(table.scheduledDate, today)).limit(2000);
      return NextResponse.json({ schedule: rows });
    } else {
      const table = WEEKLY_TABLES[plan as WeeklyPlan];
      if (!table) return NextResponse.json({ error: `Unknown weekly plan "${plan}"` }, { status: 400 });
      const rows = await db.select().from(table).where(gte(table.weekStart, today)).limit(2000);
      return NextResponse.json({ schedule: rows });
    }
  } catch (err) {
    return NextResponse.json({ schedule: [] });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { date, type, plan } = await req.json();

  if ((type || "daily") === "daily") {
    const table = DAILY_TABLES[(plan || "basic") as DailyPlan];
    if (!table) return NextResponse.json({ error: `Unknown daily plan "${plan}"` }, { status: 400 });
    await db.delete(table).where(eq(table.scheduledDate, date));
  } else {
    const table = WEEKLY_TABLES[(plan || "plus") as WeeklyPlan];
    if (!table) return NextResponse.json({ error: `Unknown weekly plan "${plan}"` }, { status: 400 });
    await db.delete(table).where(eq(table.weekStart, date));
  }
  return NextResponse.json({ success: true });
}