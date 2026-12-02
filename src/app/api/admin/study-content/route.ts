import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminLogs, cheatSheets, formulas, materials, notes, subjects } from "@/db/schema";

const CONTENT_TYPES = ["note", "formula", "cheat", "material"] as const;
type ContentType = (typeof CONTENT_TYPES)[number];

function isAdmin(req: NextRequest) {
  return req.headers.get("x-admin-secret") === process.env.ADMIN_SECRET;
}

function asType(value: string | null): ContentType | null {
  return CONTENT_TYPES.includes(value as ContentType) ? (value as ContentType) : null;
}

function cleanString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function cleanNullableString(value: unknown) {
  const str = cleanString(value);
  return str || null;
}

function cleanNumber(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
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

export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { searchParams } = new URL(req.url);
    const type = asType(searchParams.get("type")) || "note";
    const branch = searchParams.get("branch") || "CME";
    const activeOnly = searchParams.get("activeOnly") === "1";

    if (type === "note") {
      const branchMatch = or(eq(notes.branchId, branch), eq(notes.isCommon, true));
      const rows = await db
        .select({
          id: notes.id,
          branchId: notes.branchId,
          isCommon: notes.isCommon,
          subjectId: notes.subjectId,
          subjectName: subjects.name,
          topic: notes.topic,
          title: notes.title,
          content: notes.content,
          noteType: notes.noteType,
          minPlan: notes.minPlan,
          isActive: notes.isActive,
          createdAt: notes.createdAt,
        })
        .from(notes)
        .leftJoin(subjects, eq(notes.subjectId, subjects.id))
        .where(activeOnly ? and(branchMatch, eq(notes.isActive, true)) : branchMatch)
        .orderBy(desc(notes.id));
      return NextResponse.json({ items: rows });
    }

    if (type === "formula") {
      const branchMatch = or(eq(formulas.branchId, branch), eq(formulas.isCommon, true));
      const rows = await db
        .select({
          id: formulas.id,
          branchId: formulas.branchId,
          isCommon: formulas.isCommon,
          subjectId: formulas.subjectId,
          subjectName: subjects.name,
          topic: formulas.topic,
          formulaName: formulas.formulaName,
          formulaText: formulas.formulaText,
          example: formulas.example,
          minPlan: formulas.minPlan,
          isActive: formulas.isActive,
        })
        .from(formulas)
        .leftJoin(subjects, eq(formulas.subjectId, subjects.id))
        .where(activeOnly ? and(branchMatch, eq(formulas.isActive, true)) : branchMatch)
        .orderBy(desc(formulas.id));
      return NextResponse.json({ items: rows });
    }

    if (type === "cheat") {
      const branchMatch = or(eq(cheatSheets.branchId, branch), eq(cheatSheets.isCommon, true));
      const rows = await db
        .select({
          id: cheatSheets.id,
          branchId: cheatSheets.branchId,
          isCommon: cheatSheets.isCommon,
          subjectId: cheatSheets.subjectId,
          subjectName: subjects.name,
          topic: cheatSheets.topic,
          pointText: cheatSheets.pointText,
          importance: cheatSheets.importance,
          minPlan: cheatSheets.minPlan,
          isActive: cheatSheets.isActive,
        })
        .from(cheatSheets)
        .leftJoin(subjects, eq(cheatSheets.subjectId, subjects.id))
        .where(activeOnly ? and(branchMatch, eq(cheatSheets.isActive, true)) : branchMatch)
        .orderBy(desc(cheatSheets.id));
      return NextResponse.json({ items: rows });
    }

    const materialBranchMatch = or(eq(materials.branchId, branch), eq(materials.isCommon, true));
    const rows = await db
      .select({
        id: materials.id,
        branchId: materials.branchId,
        isCommon: materials.isCommon,
        subjectId: materials.subjectId,
        subjectName: subjects.name,
        title: materials.title,
        materialType: materials.materialType,
        fileUrl: materials.fileUrl,
        pages: materials.pages,
        minPlan: materials.minPlan,
        isActive: materials.isActive,
        createdAt: materials.createdAt,
      })
      .from(materials)
      .leftJoin(subjects, eq(materials.subjectId, subjects.id))
      .where(activeOnly ? and(materialBranchMatch, eq(materials.isActive, true)) : materialBranchMatch)
      .orderBy(desc(materials.id));
    return NextResponse.json({ items: rows });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load study content";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const type = asType(body.type);
    if (!type) return NextResponse.json({ error: "Invalid content type" }, { status: 400 });

    const rawItems = Array.isArray(body.items) ? body.items : [body.item || body];
    if (!rawItems.length) return NextResponse.json({ error: "No items supplied" }, { status: 400 });

    const insertedIds: number[] = [];

    for (const raw of rawItems) {
      // isCommon (a.k.a. "Common Subject — upload to ALL branches") means this
      // ONE row applies to every branch. When set, branchId is stored as NULL
      // instead of inserting a duplicate row per branch — mirrors subjects.isCommon.
      const isCommon = cleanBool(raw.isCommon ?? raw.is_common ?? body.isCommon ?? body.is_common, false);
      const branchId = isCommon
        ? null
        : cleanString(raw.branchId || raw.branch_id || body.branchId || body.branch_id || "CME");
      const subjectId = cleanNumber(raw.subjectId ?? raw.subject_id ?? body.subjectId ?? body.subject_id);
      const minPlan = cleanString(raw.minPlan || raw.min_plan || body.minPlan || body.min_plan || "free");
      const isActive = cleanBool(raw.isActive ?? raw.is_active ?? body.isActive ?? body.is_active, true);

      if (!isCommon && !branchId) return NextResponse.json({ error: "branchId required" }, { status: 400 });

      if (type === "note") {
        const title = cleanString(raw.title);
        const topic = cleanString(raw.topic);
        const content = cleanString(raw.content);
        if (!title || !topic || !content) {
          return NextResponse.json({ error: "note title, topic, and content are required" }, { status: 400 });
        }
        const [row] = await db.insert(notes).values({
          branchId,
          isCommon,
          subjectId,
          topic,
          title,
          content,
          noteType: cleanString(raw.noteType || raw.note_type || "theory") || "theory",
          minPlan,
          isActive,
        }).returning({ id: notes.id });
        insertedIds.push(row.id);
      }

      if (type === "formula") {
        const topic = cleanString(raw.topic);
        const formulaName = cleanString(raw.formulaName || raw.formula_name);
        const formulaText = cleanString(raw.formulaText || raw.formula_text);
        if (!topic || !formulaName || !formulaText) {
          return NextResponse.json({ error: "formula topic, formulaName, and formulaText are required" }, { status: 400 });
        }
        const [row] = await db.insert(formulas).values({
          branchId,
          isCommon,
          subjectId,
          topic,
          formulaName,
          formulaText,
          example: cleanNullableString(raw.example),
          minPlan,
          isActive,
        }).returning({ id: formulas.id });
        insertedIds.push(row.id);
      }

      if (type === "cheat") {
        const topic = cleanString(raw.topic);
        const pointText = cleanString(raw.pointText || raw.point_text || raw.content);
        if (!topic || !pointText) {
          return NextResponse.json({ error: "shortcut topic and pointText are required" }, { status: 400 });
        }
        const [row] = await db.insert(cheatSheets).values({
          branchId,
          isCommon,
          subjectId,
          topic,
          pointText,
          importance: cleanString(raw.importance || "medium") || "medium",
          minPlan,
          isActive,
        }).returning({ id: cheatSheets.id });
        insertedIds.push(row.id);
      }

      if (type === "material") {
        const title = cleanString(raw.title);
        const materialType = cleanString(raw.materialType || raw.material_type || "pdf_notes") || "pdf_notes";
        const fileUrl = cleanString(raw.fileUrl || raw.file_url);
        if (!title || !fileUrl) {
          return NextResponse.json({ error: "material title and fileUrl are required" }, { status: 400 });
        }
        const [row] = await db.insert(materials).values({
          branchId,
          isCommon,
          subjectId,
          title,
          materialType,
          fileUrl,
          pages: cleanNumber(raw.pages),
          minPlan,
          isActive,
        }).returning({ id: materials.id });
        insertedIds.push(row.id);
      }
    }

    await logAction("study_content_created", { type, count: insertedIds.length, ids: insertedIds });
    return NextResponse.json({ success: true, type, count: insertedIds.length, ids: insertedIds });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save study content";
    console.error("/api/admin/study-content POST:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const type = asType(body.type);
    const id = Number(body.id);
    if (!type || !id) return NextResponse.json({ error: "type and id required" }, { status: 400 });

    const isActive = cleanBool(body.isActive ?? body.is_active, true);
    if (type === "note") await db.update(notes).set({ isActive }).where(eq(notes.id, id));
    if (type === "formula") await db.update(formulas).set({ isActive }).where(eq(formulas.id, id));
    if (type === "cheat") await db.update(cheatSheets).set({ isActive }).where(eq(cheatSheets.id, id));
    if (type === "material") await db.update(materials).set({ isActive }).where(eq(materials.id, id));

    await logAction("study_content_status_changed", { type, id, isActive });
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update study content";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}