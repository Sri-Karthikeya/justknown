import { desc, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { payments } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { ensurePaymentGrant } from "@/lib/grants";
import { requireUser } from "@/lib/require-user";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  try {
    const [row] = await db.select().from(payments).where(eq(payments.uid, auth.uid)).orderBy(desc(payments.id)).limit(1);
    if (!row) return apiOk({ payment: null });
    await ensurePaymentGrant(row);
    const active = ["under_review", "urgent_review", "approved"].includes(row.status ?? "");
    const status = active ? "active" : row.status === "revoked" ? "revoked" : row.status === "expired" ? "expired" : "awaiting_payment";
    return apiOk({ payment: { id: row.id, status, amount: row.amount, reference: row.reference, createdAt: row.createdAt?.toISOString() ?? row.submittedAt?.toISOString() ?? null, expiresAt: row.sessionExpiresAt?.toISOString() ?? null } });
  } catch (err) {
    console.error("GET /api/payments/mine failed", err);
    return apiError(503, "try_again", "Unable to load payment status.");
  }
}
