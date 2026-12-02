// ── /api/materials/route.ts ─────────────────────────────────────────────────
export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken } from "@/lib/firebase-admin";
import { getVerifiedPlan } from "@/lib/get-verified-plan";
import { db } from "@/lib/db";
import { cheatSheets, formulas, materials, notes, subjects } from "@/db/schema";
import { desc, eq, and, or } from "drizzle-orm";

const PLAN_ORDER = ["free","basic","plus","pro"];
function planIndex(p: string) {
  const idx = PLAN_ORDER.indexOf(p);
  return idx === -1 ? 0 : idx;
}

export async function GET(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const { searchParams } = new URL(req.url);
    const branch = searchParams.get("branch") || "CME";
    const userPlan = await getVerifiedPlan(uid);
    const type = searchParams.get("type") || "material";
    const userPlanIdx = planIndex(userPlan);

    if (type === "material") {
      const rows = await db
        .select({
          id: materials.id,
          branchId: materials.branchId,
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
        .where(and(or(eq(materials.branchId, branch), eq(materials.isCommon, true)), eq(materials.isActive, true)))
        .orderBy(desc(materials.createdAt));
      const enriched = rows.map(m => {
        const accessible = userPlanIdx >= planIndex(m.minPlan || "free");
        return {
          ...m,
          fileUrl: accessible ? m.fileUrl : null,
          accessible,
        };
      });
      return NextResponse.json({ items: enriched });
    }

    if (type === "note") {
      const rows = await db
        .select({
          id: notes.id,
          branchId: notes.branchId,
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
        .where(and(or(eq(notes.branchId, branch), eq(notes.isCommon, true)), eq(notes.isActive, true)))
        .orderBy(desc(notes.createdAt));
      const enriched = rows.map(n => ({
        ...n,
        content: userPlanIdx >= planIndex(n.minPlan || "free") ? n.content : null,
        accessible: userPlanIdx >= planIndex(n.minPlan || "free"),
      }));
      return NextResponse.json({ items: enriched });
    }

    if (type === "formula") {
      const rows = await db
        .select({
          id: formulas.id,
          branchId: formulas.branchId,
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
        .where(and(or(eq(formulas.branchId, branch), eq(formulas.isCommon, true)), eq(formulas.isActive, true)));
      const enriched = rows.map(f => {
        const accessible = userPlanIdx >= planIndex(f.minPlan || "free");
        return {
          ...f,
          formulaText: accessible ? f.formulaText : null,
          example: accessible ? f.example : null,
          accessible,
        };
      });
      return NextResponse.json({ items: enriched });
    }

    if (type === "cheat") {
      const rows = await db
        .select({
          id: cheatSheets.id,
          branchId: cheatSheets.branchId,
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
        .where(and(or(eq(cheatSheets.branchId, branch), eq(cheatSheets.isCommon, true)), eq(cheatSheets.isActive, true)));
      const enriched = rows.map(c => ({
        ...c,
        pointText: userPlanIdx >= planIndex(c.minPlan || "free") ? c.pointText : null,
        accessible: userPlanIdx >= planIndex(c.minPlan || "free"),
      }));
      return NextResponse.json({ items: enriched });
    }

    return NextResponse.json({ items: [] });
  } catch (err) {
    console.error("/api/materials:", err);
    return NextResponse.json({ items: [], error: "Failed to load materials" }, { status: 500 });
  }
}
