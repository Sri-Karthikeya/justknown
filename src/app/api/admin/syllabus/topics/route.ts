export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminLogs, subjects, syllabusChapters, syllabusTopics } from "@/db/schema";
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

function normalizeTopicRow(raw: any) {
  const chapterId = cleanNumber(raw.chapterId ?? raw.chapter_id);
  const name = cleanString(raw.name);
  if (!chapterId || !name) {
    throw new Error("chapterId and name are required");
  }
  return {
    chapterId,
    name,
    topicNo: cleanNumber(raw.topicNo ?? raw.topic_no, 0),
    description: cleanNullableString(raw.description),
    isActive: cleanBool(raw.isActive ?? raw.is_active, true),
  };
}

// GET — list all topics, joined with chapter + subject name, for the admin table.
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await db
    .select({
      id: syllabusTopics.id,
      chapterId: syllabusTopics.chapterId,
      chapterName: syllabusChapters.name,
      subjectId: syllabusChapters.subjectId,
      subjectName: subjects.name,
      branchId: subjects.branchId,
      name: syllabusTopics.name,
      topicNo: syllabusTopics.topicNo,
      description: syllabusTopics.description,
      isActive: syllabusTopics.isActive,
    })
    .from(syllabusTopics)
    .leftJoin(syllabusChapters, eq(syllabusTopics.chapterId, syllabusChapters.id))
    .leftJoin(subjects, eq(syllabusChapters.subjectId, subjects.id))
    .orderBy(asc(subjects.name), asc(syllabusChapters.chapterNo), asc(syllabusTopics.topicNo), asc(syllabusTopics.id));

  return NextResponse.json({ items: rows });
}

// POST — create one or many topics. Body: { item } or { items: [...] }.
export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const rawItems = Array.isArray(body.items) ? body.items : [body.item || body];
    if (!rawItems.length) return NextResponse.json({ error: "No topics supplied" }, { status: 400 });

    const ids: number[] = [];
    for (const raw of rawItems) {
      const item = normalizeTopicRow(raw);
      const [row] = await db.insert(syllabusTopics).values(item).returning({ id: syllabusTopics.id });
      ids.push(row.id);
    }

    await logAction("syllabus_topics_created", { count: ids.length, ids });
    return NextResponse.json({ success: true, count: ids.length, ids });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save topics";
    console.error("/api/admin/syllabus/topics POST:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH — update a topic (full row via { id, item }) or just toggle isActive via { id, isActive }.
export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const id = Number(body.id);
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    if (body.item || body.name || body.chapterId) {
      const updates = normalizeTopicRow(body.item || body);
      await db.update(syllabusTopics).set(updates).where(eq(syllabusTopics.id, id));
      await logAction("syllabus_topic_updated", { id });
      return NextResponse.json({ success: true });
    }

    const isActive = cleanBool(body.isActive ?? body.is_active, true);
    await db.update(syllabusTopics).set({ isActive }).where(eq(syllabusTopics.id, id));
    await logAction("syllabus_topic_status_changed", { id, isActive });
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update topic";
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
    await db.delete(syllabusTopics).where(eq(syllabusTopics.id, id));
  } catch (err) {
    if (isForeignKeyViolation(err)) {
      return NextResponse.json({ error: "This topic has a learning path. Unpublish and delete the path first." }, { status: 409 });
    }
    console.error("/api/admin/syllabus/topics DELETE:", err);
    return NextResponse.json({ error: "Failed to delete topic" }, { status: 500 });
  }
  await logAction("syllabus_topic_deleted", { id });
  return NextResponse.json({ success: true });
}
