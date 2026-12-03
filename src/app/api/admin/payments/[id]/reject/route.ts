import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { payments } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { authorizePaymentAdmin, logPaymentAdmin } from "@/lib/payment-admin";

export const dynamic = "force-dynamic";
export async function POST(req: NextRequest, context: { params: { id: string } }) {
  const auth = await authorizePaymentAdmin(req);
  if (!auth.ok) return auth.response;
  const id = Number(context.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return apiError(400, "invalid_input", "Invalid payment id.");
  const body = await req.json().catch(() => null);
  if (!body || typeof body.reason !== "string" || body.reason.trim().length < 3 || body.reason.length > 300) return apiError(400, "invalid_input", "A reason between 3 and 300 characters is required.");
  try {
    const [row] = await db.update(payments).set({ status: "rejected", verifiedAt: new Date(), verifiedBy: auth.adminUid, revokeReason: body.reason.trim() })
      .where(and(eq(payments.id, id), eq(payments.status, "pending"))).returning({ id: payments.id, uid: payments.uid });
    if (!row) return apiError(409, "conflict", "Only legacy pending payments can be rejected.");
    await logPaymentAdmin(auth.adminUid, "payment_reject_legacy", row.uid, { paymentId: id, reason: body.reason.trim() });
    return apiOk({ id, status: "rejected" });
  } catch (err) { console.error("legacy payment rejection failed", err); return apiError(503, "try_again", "Unable to reject payment."); }
}
