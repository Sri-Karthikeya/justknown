export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { and, eq, notExists, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminLogs, learningPathProgress, learningPaths } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import { apiError } from "@/lib/api-errors";
import { parseJson } from "@/lib/validate";
import { pathMetaSchema } from "@/lib/admin-learning-paths";

const PRIVATE_HEADERS = { "Cache-Control": "no-store", Vary: "Authorization" };

function pathIdFrom(context: { params: { pathId: string } }): number | null {
  const id = Number(context.params.pathId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function logWrite(adminUid: string, action: string, metadata: Record<string, unknown>) {
  await db.insert(adminLogs).values({ adminUid, action, metadata: JSON.stringify(metadata) });
}

export async function PUT(req: NextRequest, context: { params: { pathId: string } }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const pathId = pathIdFrom(context);
  if (!pathId) return apiError(400, "invalid_input", "Invalid pathId", PRIVATE_HEADERS);

  const parsed = await parseJson(req, pathMetaSchema);
  if (!parsed.ok) return parsed.response;
  const updates = parsed.data;
  if (Object.keys(updates).length === 0) return apiError(400, "invalid_input", "At least one field is required", PRIVATE_HEADERS);

  try {
    const [existing] = await db.select({ id: learningPaths.id }).from(learningPaths)
      .where(eq(learningPaths.id, pathId)).limit(1);
    if (!existing) return apiError(404, "not_found", "Learning path not found", PRIVATE_HEADERS);

    await db.update(learningPaths).set({ ...updates, version: sql`${learningPaths.version} + 1`, updatedAt: new Date() })
      .where(eq(learningPaths.id, pathId));
    await logWrite(auth.adminUid, "learning_path_updated", { pathId, fields: Object.keys(updates) });
    return NextResponse.json({ success: true }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("PUT /api/admin/learning-paths/[pathId]:", error);
    return apiError(500, "server_error", "Failed to update learning path", PRIVATE_HEADERS);
  }
}

export async function DELETE(req: NextRequest, context: { params: { pathId: string } }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const pathId = pathIdFrom(context);
  if (!pathId) return apiError(400, "invalid_input", "Invalid pathId", PRIVATE_HEADERS);

  try {
    const [deleted] = await db.delete(learningPaths)
      .where(and(
        eq(learningPaths.id, pathId),
        eq(learningPaths.status, "draft"),
        notExists(db.select({ uid: learningPathProgress.uid }).from(learningPathProgress)
          .where(eq(learningPathProgress.pathId, pathId))),
      ))
      .returning({ id: learningPaths.id });
    if (!deleted) {
      const [path] = await db.select({ status: learningPaths.status }).from(learningPaths)
        .where(eq(learningPaths.id, pathId)).limit(1);
      if (!path) return apiError(404, "not_found", "Learning path not found", PRIVATE_HEADERS);
      if (path.status !== "draft") return apiError(409, "conflict", "Only a draft path can be deleted", PRIVATE_HEADERS);
      return apiError(409, "conflict", "A path with student progress cannot be deleted", PRIVATE_HEADERS);
    }
    await logWrite(auth.adminUid, "learning_path_deleted", { pathId });
    return NextResponse.json({ success: true }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("DELETE /api/admin/learning-paths/[pathId]:", error);
    return apiError(500, "server_error", "Failed to delete learning path", PRIVATE_HEADERS);
  }
}
