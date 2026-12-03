export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminLogs, subjects, syllabusChapters } from "@/db/schema";
import { isForeignKeyViolation } from "@/lib/admin-learning-paths";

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

async function logAction(action: string, metadata: Record<string, unknown>) {
  await db.insert(adminLogs).values({
    adminUid: "admin_panel",
    action,
    metadata: JSON.stringify(metadata),
  });
}

function normalizeChapterRow(raw: any) {
  const subjectId = cleanNumber(raw.subjectId ?? raw.subject_id);
  const name = cleanString(raw.name);
  if (!subjectId || !name) {
    throw new Error("subjectId and name are required");
  }
  return {
    subjectId,
    name,
    chapterNo: cleanNumber(raw.chapterNo ?? raw.chapter_no, 0),
    description: cleanNullableString(raw.description),
    isActive: cleanBool(raw.isActive ?? raw.is_active, true),
  };
}

// GET — list all chapters, joined with subject name, for the admin panel table.
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await db
    .select({
      id: syllabusChapters.id,
      subjectId: syllabusChapters.subjectId,
      subjectName: subjects.name,
      branchId: subjects.branchId,
      name: syllabusChapters.name,
      chapterNo: syllabusChapters.chapterNo,
      description: syllabusChapters.description,
      isActive: syllabusChapters.isActive,
    })
    .from(syllabusChapters)
    .leftJoin(subjects, eq(syllabusChapters.subjectId, subjects.id))
    .orderBy(asc(subjects.name), asc(syllabusChapters.chapterNo), asc(syllabusChapters.id));

  return NextResponse.json({ items: rows });
}

// POST — create one or many chapters. Body: { item } or { items: [...] }.
export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const rawItems = Array.isArray(body.items) ? body.items : [body.item || body];
    if (!rawItems.length) return NextResponse.json({ error: "No chapters supplied" }, { status: 400 });

    const ids: number[] = [];
    for (const raw of rawItems) {
      const item = normalizeChapterRow(raw);
      const [row] = await db.insert(syllabusChapters).values(item).returning({ id: syllabusChapters.id });
      ids.push(row.id);
    }

    await logAction("syllabus_chapters_created", { count: ids.length, ids });
    return NextResponse.json({ success: true, count: ids.length, ids });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save chapters";
    console.error("/api/admin/syllabus POST:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH — update a chapter (full row via { id, item }) or just toggle isActive via { id, isActive }.
export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const id = Number(body.id);
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    if (body.item || body.name || body.subjectId) {
      const updates = normalizeChapterRow(body.item || body);
      await db.update(syllabusChapters).set(updates).where(eq(syllabusChapters.id, id));
      await logAction("syllabus_chapter_updated", { id });
      return NextResponse.json({ success: true });
    }

    const isActive = cleanBool(body.isActive ?? body.is_active, true);
    await db.update(syllabusChapters).set({ isActive }).where(eq(syllabusChapters.id, id));
    await logAction("syllabus_chapter_status_changed", { id, isActive });
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update chapter";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE — ?id=123
export async function DELETE(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  try {
    await db.delete(syllabusChapters).where(eq(syllabusChapters.id, id));
  } catch (err) {
    if (isForeignKeyViolation(err)) {
      return NextResponse.json({ error: "This chapter has a learning path. Unpublish and delete the path first." }, { status: 409 });
    }
    console.error("/api/admin/syllabus DELETE:", err);
    return NextResponse.json({ error: "Failed to delete chapter" }, { status: 500 });
  }
  await logAction("syllabus_chapter_deleted", { id });
  return NextResponse.json({ success: true });
}
