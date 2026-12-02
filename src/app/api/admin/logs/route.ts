import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { adminLogs } from "@/db/schema";
import { desc } from "drizzle-orm";

function isAdmin(req: NextRequest) {
  return req.headers.get("x-admin-secret") === process.env.ADMIN_SECRET;
}

export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = parseInt(new URL(req.url).searchParams.get("limit") || "50");
  const logs = await db.select().from(adminLogs).orderBy(desc(adminLogs.createdAt)).limit(limit);
  return NextResponse.json({ logs });
}
