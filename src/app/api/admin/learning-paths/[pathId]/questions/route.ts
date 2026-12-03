export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminLogs, learningPathQuestions, learningPaths } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import { apiError } from "@/lib/api-errors";
import { parseJson } from "@/lib/validate";
import { replaceQuestionsSchema } from "@/lib/admin-learning-paths";

const PRIVATE_HEADERS = { "Cache-Control": "no-store", Vary: "Authorization" };

export async function PUT(req: NextRequest, context: { params: { pathId: string } }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const pathId = Number(context.params.pathId);
  if (!Number.isInteger(pathId) || pathId <= 0) return apiError(400, "invalid_input", "Invalid pathId", PRIVATE_HEADERS);
  const parsed = await parseJson(req, replaceQuestionsSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const [path] = await db.select({ id: learningPaths.id }).from(learningPaths)
      .where(eq(learningPaths.id, pathId)).limit(1);
    if (!path) return apiError(404, "not_found", "Learning path not found", PRIVATE_HEADERS);

    const rows = parsed.data.questions.map((question, index) => ({
      pathId,
      position: index + 1,
      questionText: question.questionText,
      optionA: question.options[0],
      optionB: question.options[1],
      optionC: question.options[2],
      optionD: question.options[3],
      correctOption: question.correctOption,
      solution: question.solution ?? null,
      isActive: question.isActive ?? true,
    }));
    const deleteExisting = db.delete(learningPathQuestions).where(eq(learningPathQuestions.pathId, pathId));
    const bumpVersion = db.update(learningPaths)
      .set({ version: sql`${learningPaths.version} + 1`, updatedAt: new Date() })
      .where(eq(learningPaths.id, pathId));
    if (rows.length) {
      await db.batch([deleteExisting, db.insert(learningPathQuestions).values(rows), bumpVersion]);
    } else {
      await db.batch([deleteExisting, bumpVersion]);
    }
    await db.insert(adminLogs).values({
      adminUid: auth.adminUid,
      action: "learning_path_questions_replaced",
      metadata: JSON.stringify({ pathId, count: rows.length }),
    });
    return NextResponse.json({ success: true, count: rows.length }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("PUT /api/admin/learning-paths/[pathId]/questions:", error);
    return apiError(500, "server_error", "Failed to replace questions", PRIVATE_HEADERS);
  }
}
