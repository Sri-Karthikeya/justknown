export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminLogs, learningPaths } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import { apiError } from "@/lib/api-errors";

const PRIVATE_HEADERS = { "Cache-Control": "no-store", Vary: "Authorization" };

export async function POST(req: NextRequest, context: { params: { pathId: string } }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const pathId = Number(context.params.pathId);
  if (!Number.isInteger(pathId) || pathId <= 0) return apiError(400, "invalid_input", "Invalid pathId", PRIVATE_HEADERS);

  try {
    const [path] = await db.select({ chapterId: learningPaths.chapterId }).from(learningPaths)
      .where(eq(learningPaths.id, pathId)).limit(1);
    if (!path) return apiError(404, "not_found", "Learning path not found", PRIVATE_HEADERS);
    await db.update(learningPaths).set({ status: "draft", updatedAt: new Date() }).where(eq(learningPaths.id, pathId));
    await db.insert(adminLogs).values({ adminUid: auth.adminUid, action: "learning_path_unpublished", metadata: JSON.stringify({ pathId, chapterId: path.chapterId }) });
    return NextResponse.json({ success: true, status: "draft" }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("POST /api/admin/learning-paths/[pathId]/unpublish:", error);
    return apiError(500, "server_error", "Failed to unpublish learning path", PRIVATE_HEADERS);
  }
}
