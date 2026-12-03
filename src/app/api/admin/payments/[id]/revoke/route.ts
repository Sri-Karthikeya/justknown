import { and, eq, inArray, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { payments } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { revokePaymentGrant } from "@/lib/grants";
import { getEntitlement } from "@/lib/entitlement";
import { authorizePaymentAdmin, logPaymentAdmin } from "@/lib/payment-admin";
import { adminDb } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";
export async function POST(req: NextRequest, context: { params: { id: string } }) {
  const auth = await authorizePaymentAdmin(req);
  if (!auth.ok) return auth.response;
  const id = Number(context.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return apiError(400, "invalid_input", "Invalid payment id.");
  const body = await req.json().catch(() => ({}));
  if (typeof body.reason !== "string" || body.reason.trim().length < 3 || body.reason.length > 300 || (body.notifyUser !== undefined && typeof body.notifyUser !== "boolean")) return apiError(400, "invalid_input", "A reason between 3 and 300 characters is required.");
  try {
    const [current] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
    if (!current) return apiError(404, "not_found", "Payment not found.");
    const alreadyRevoked = current.status === "revoked";
    if (!alreadyRevoked) {
      const [updated] = await db.update(payments).set({ status: "revoked", revokedAt: new Date(), revokedBy: auth.adminUid, revokeReason: body.reason.trim() })
        .where(and(eq(payments.id, id), inArray(payments.status, ["under_review", "urgent_review", "approved"]))).returning({ id: payments.id });
      if (!updated) return apiError(409, "conflict", "Payment status has changed.");
    }
    await logPaymentAdmin(auth.adminUid, "payment_revoke", current.uid, { paymentId: id, reason: body.reason.trim(), alreadyRevoked });
    try { await revokePaymentGrant(current.uid, id, Date.now(), current.grantStartsAt?.getTime() ?? Date.now()); }
    catch (err) {
      await db.update(payments).set({ flags: sql`array_append(${payments.flags}, 'revoke_sync_pending')` }).where(eq(payments.id, id));
      throw err;
    }
    await db.update(payments).set({ flags: sql`array_remove(${payments.flags}, 'revoke_sync_pending')` }).where(eq(payments.id, id));
    if (body.notifyUser === true) await adminDb.ref(`2027users/${current.uid}/notifications`).push({ type: "payment_revoked", message: "Plus access from one of your payments was removed. Please contact Support Chat.", createdAt: Date.now(), read: false });
    const entitlements = await getEntitlement(current.uid);
    return apiOk({ id, status: "revoked", alreadyRevoked, entitlements });
  } catch (err) {
    console.error("payment revoke failed", err);
    return apiError(503, "try_again", "Payment status saved, but grant sync failed. Retry the action.");
  }
}
