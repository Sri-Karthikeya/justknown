import { NextRequest } from "next/server";
import { count, inArray } from "drizzle-orm";
import { payments } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { authorizePaymentAdmin } from "@/lib/payment-admin";
import { adminDb } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await authorizePaymentAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const statuses = ["under_review", "urgent_review", "approved", "revoked", "pending"];
    const rows = await db.select({ status: payments.status, count: count() }).from(payments).where(inArray(payments.status, statuses)).groupBy(payments.status);
    const counts: Record<string, number> = { under_review: 0, urgent_review: 0, approved: 0, revoked: 0, legacy_pending: 0 };
    for (const row of rows) counts[row.status === "pending" ? "legacy_pending" : row.status ?? ""] = Number(row.count);
    const activeRows = await db.select({ id: payments.id, uid: payments.uid }).from(payments).where(inArray(payments.status, ["under_review", "urgent_review", "approved"]));
    const grantSnapshots = await Promise.all(activeRows.map(({ id, uid }) => adminDb.ref(`2027users/${uid}/grants/${id}`).get().catch(() => null)));
    const activePaymentGrants = grantSnapshots.filter((snapshot) => snapshot?.exists() && snapshot.val()?.revokedAt == null).length;
    return apiOk({ counts, activePaymentGrants });
  } catch (err) {
    console.error("admin payment summary failed", err);
    return apiError(503, "try_again", "Unable to load payment summary.");
  }
}
