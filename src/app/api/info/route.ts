export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { infoPages } from "@/db/schema";
import { getOptionalUid, getVerifiedPlan } from "@/lib/get-verified-plan";

const PLAN_ORDER = ["free", "basic", "plus", "pro"];

function planIndex(plan: string) {
  const idx = PLAN_ORDER.indexOf(plan);
  return idx === -1 ? 0 : idx;
}

function withoutLockedBody(row: any, accessible: boolean) {
  return {
    ...row,
    accessible,
    content: accessible ? row.content : null,
    contentJson: accessible ? row.contentJson : null,
    links: accessible ? row.links : null,
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const branch = searchParams.get("branch");
    const userPlan = await getVerifiedPlan(await getOptionalUid(req));
    const slug = searchParams.get("slug");
    const category = searchParams.get("category");
    const userPlanIdx = planIndex(userPlan);

    const branchWhere = branch
      ? or(isNull(infoPages.branchId), eq(infoPages.branchId, branch))
      : undefined;

    const filters = [
      eq(infoPages.isActive, true),
      branchWhere,
      slug ? eq(infoPages.slug, slug) : undefined,
      category && category !== "all" ? eq(infoPages.category, category) : undefined,
    ].filter(Boolean) as any[];

    const rows = await db
      .select()
      .from(infoPages)
      .where(and(...filters))
      .orderBy(desc(infoPages.priority), desc(infoPages.publishedAt), desc(infoPages.id));

    const items = rows.map((row) =>
      withoutLockedBody(row, userPlanIdx >= planIndex(row.minPlan || "free"))
    );

    if (slug) {
      const item = items[0];
      if (!item) return NextResponse.json({ error: "Info page not found" }, { status: 404 });
      return NextResponse.json({ item });
    }

    return NextResponse.json({ items });
  } catch (err) {
    console.error("/api/info:", err);
    return NextResponse.json({ items: [], error: "Failed to load info pages" }, { status: 500 });
  }
}
