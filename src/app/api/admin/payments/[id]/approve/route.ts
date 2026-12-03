import { and, eq, inArray } from "drizzle-orm";
import { NextRequest } from "next/server";
import { payments } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { createPaymentGrant, ensurePaymentGrant, restorePaymentGrant } from "@/lib/grants";
import { authorizePaymentAdmin, logPaymentAdmin } from "@/lib/payment-admin";

export const dynamic = "force-dynamic";
export async function POST(req: NextRequest, context: { params: { id: string } }) {
  const auth = await authorizePaymentAdmin(req);
  if (!auth.ok) return auth.response;
  const id = Number(context.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return apiError(400, "invalid_input", "Invalid payment id.");
  const body = await req.json().catch(() => ({}));
  if (body.note !== undefined && (typeof body.note !== "string" || body.note.length > 300)) return apiError(400, "invalid_input", "Note must be 300 characters or fewer.");
  try {
    const [current] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
    if (!current) return apiError(404, "not_found", "Payment not found.");
    const startsAt = current.grantStartsAt ?? new Date();
    const [updated] = await db.update(payments).set({ status: "approved", approvedAt: new Date(), approvedBy: auth.adminUid, adminNote: body.note ?? null, revokedAt: null, revokedBy: null, grantStartsAt: startsAt })
      .where(and(eq(payments.id, id), inArray(payments.status, ["under_review", "urgent_review", "revoked", "pending"]))).returning();
    if (!updated) return apiError(409, "conflict", "Payment status has changed.");
    await logPaymentAdmin(auth.adminUid, "payment_approve", current.uid, { paymentId: id, note: body.note ?? null });
    if (current.status === "revoked") await restorePaymentGrant(current.uid, current.id);
    else if (current.status === "pending") await createPaymentGrant({ uid: current.uid, paymentId: id, startsAt: startsAt.getTime() });
    else await ensurePaymentGrant(updated);
    return apiOk({ id, status: "approved" });
  } catch (err) {
    console.error("payment approval failed", err);
    return apiError(503, "try_again", "Payment status saved, but follow-up sync failed. Retry the action.");
  }
}
