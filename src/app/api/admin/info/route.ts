export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminLogs, infoPages } from "@/db/schema";

function isAdmin(req: NextRequest) {
  return req.headers.get("x-admin-secret") === process.env.ADMIN_SECRET;
}

function cleanString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function cleanNullableString(value: unknown) {
  const valueStr = cleanString(value);
  return valueStr || null;
}

function cleanNumber(value: unknown, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function cleanBool(value: unknown, fallback = true) {
  return typeof value === "boolean" ? value : fallback;
}

function cleanArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item).trim()).filter(Boolean);
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 150);
}

function normalizeLinks(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((link) => ({
      label: cleanString((link as any)?.label),
      url: cleanString((link as any)?.url),
      note: cleanNullableString((link as any)?.note),
    }))
    .filter((link) => link.label && /^https?:\/\//i.test(link.url));
}

function normalizeBlocks(value: unknown) {
  if (!Array.isArray(value)) return null;
  return value
    .map((block) => {
      const type = cleanString((block as any)?.type || "paragraph");
      const text = cleanString((block as any)?.text);
      const items = cleanArray((block as any)?.items);
      const href = cleanString((block as any)?.href);
      const label = cleanString((block as any)?.label);
      return { type, text, items, href, label };
    })
    .filter((block) => block.text || block.items.length || (block.href && block.label));
}

function fallbackContent(raw: any, blocks: any[] | null) {
  const direct = cleanString(raw.content);
  if (direct) return direct;
  if (!blocks?.length) return "";
  return blocks
    .map((block) => {
      if (block.items?.length) return block.items.join("\n");
      if (block.href && block.label) return `${block.label}: ${block.href}`;
      return block.text || "";
    })
    .filter(Boolean)
    .join("\n\n");
}

async function logAction(action: string, metadata: Record<string, unknown>) {
  await db.insert(adminLogs).values({
    adminUid: "admin_panel",
    action,
    metadata: JSON.stringify(metadata),
  });
}

function normalizeInfoRow(raw: any) {
  const title = cleanString(raw.title);
  const slug = slugify(cleanString(raw.slug) || title);
  const blocks = normalizeBlocks(raw.contentJson ?? raw.content_json ?? raw.blocks);
  const content = fallbackContent(raw, blocks);
  const summary = cleanString(raw.summary) || content.slice(0, 240);

  if (!title || !slug || !summary || !content) {
    throw new Error("title, summary/content, and slug are required");
  }

  return {
    slug,
    title,
    subtitle: cleanNullableString(raw.subtitle),
    category: cleanString(raw.category || "general") || "general",
    audience: cleanString(raw.audience || "students") || "students",
    summary,
    coverIcon: cleanString(raw.coverIcon || raw.cover_icon || "info") || "info",
    accentColor: cleanString(raw.accentColor || raw.accent_color || "blue") || "blue",
    content,
    contentJson: blocks,
    links: normalizeLinks(raw.links),
    tags: cleanArray(raw.tags),
    branchId: cleanNullableString(raw.branchId || raw.branch_id),
    minPlan: cleanString(raw.minPlan || raw.min_plan || "free") || "free",
    priority: cleanNumber(raw.priority, 0),
    readMinutes: Math.max(1, cleanNumber(raw.readMinutes || raw.read_minutes, 3)),
    isActive: cleanBool(raw.isActive ?? raw.is_active, true),
    updatedAt: new Date(),
  };
}

export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await db
    .select()
    .from(infoPages)
    .orderBy(desc(infoPages.priority), desc(infoPages.id));

  return NextResponse.json({ items: rows });
}

export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const rawItems = Array.isArray(body.items) ? body.items : [body.item || body];
    if (!rawItems.length) return NextResponse.json({ error: "No info rows supplied" }, { status: 400 });

    const ids: number[] = [];
    for (const raw of rawItems) {
      const item = normalizeInfoRow(raw);
      const [row] = await db.insert(infoPages).values(item).returning({ id: infoPages.id });
      ids.push(row.id);
    }

    await logAction("info_pages_created", { count: ids.length, ids });
    return NextResponse.json({ success: true, count: ids.length, ids });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save info pages";
    console.error("/api/admin/info POST:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const id = Number(body.id);
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    if (body.item || body.title || body.content || body.blocks || body.contentJson) {
      const updates = normalizeInfoRow(body.item || body);
      await db.update(infoPages).set(updates).where(eq(infoPages.id, id));
      await logAction("info_page_updated", { id });
      return NextResponse.json({ success: true });
    }

    const isActive = cleanBool(body.isActive ?? body.is_active, true);
    await db.update(infoPages).set({ isActive, updatedAt: new Date() }).where(eq(infoPages.id, id));
    await logAction("info_page_status_changed", { id, isActive });
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update info page";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await db.delete(infoPages).where(eq(infoPages.id, id));
  await logAction("info_page_deleted", { id });
  return NextResponse.json({ success: true });
}
