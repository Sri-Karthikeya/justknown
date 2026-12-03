import { NextRequest } from "next/server";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { payments } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { authorizePaymentAdmin, logPaymentAdmin } from "@/lib/payment-admin";
import { createPaymentGrant } from "@/lib/grants";
import { adminDb } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";
const legacyStatuses = ["pending", "verified", "rejected"];

export async function GET(req: NextRequest) {
  const auth = await authorizePaymentAdmin(req);
  if (!auth.ok) return auth.response;
  const query = new URL(req.url).searchParams;
  const category = query.get("category") || (query.get("status") ? "legacy" : "urgent_review");
  const limit = Math.min(100, Math.max(1, Number(query.get("limit") || 25)));
  const cursor = query.get("cursor");
  const email = query.get("q")?.trim();
  const statuses: Record<string, string[]> = { under_review: ["under_review"], urgent_review: ["urgent_review"], approved: ["approved"], revoked: ["revoked"], legacy: legacyStatuses, all: ["under_review", "urgent_review", "approved", "revoked", ...legacyStatuses] };
  if (!statuses[category] || !Number.isInteger(limit) || (cursor && !/^\d+$/.test(cursor))) return apiError(400, "invalid_input", "Invalid payment filters.");
  try {
    if (query.get("status")) {
      const legacyStatus = query.get("status")!;
      if (!legacyStatuses.includes(legacyStatus)) return apiError(400, "invalid_input", "Invalid legacy payment status.");
      const legacyRows = await db.select().from(payments).where(eq(payments.status, legacyStatus)).orderBy(payments.submittedAt).limit(limit);
      return apiOk({ payments: legacyRows });
    }
    const where = [inArray(payments.status, statuses[category])];
    if (cursor) where.push(lt(payments.id, Number(cursor)));
    if (email) where.push(sql`lower(${payments.email}) = lower(${email})`);
    const rows = await db.select().from(payments).where(and(...where)).orderBy(desc(payments.submittedAt), desc(payments.id)).limit(limit + 1);
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const items = await Promise.all(page.map(async (row) => {
      const snap = await adminDb.ref(`2027users/${row.uid}/profile`).get().catch(() => null);
      const profile = snap?.exists() ? snap.val() : {};
      const legacy = legacyStatuses.includes(row.status ?? "");
      return { id: row.id, category: row.status, status: row.status, legacy, reference: row.reference, plan: row.planType, expectedAmount: row.amount, ocr: { status: row.ocrStatus, amount: row.ocrAmountPaise == null ? null : row.ocrAmountPaise / 100, candidates: row.ocrCandidates ?? [], confidence: row.ocrConfidence, ms: row.ocrMs, engine: row.ocrEngine }, flags: row.flags ?? [], user: { uid: row.uid, email: row.email, name: profile?.name ?? null, branch: profile?.branch ?? null }, submittedAt: row.submittedAt?.toISOString() ?? null, grant: { startsAt: row.grantStartsAt?.toISOString() ?? null, lifetime: !!row.grantStartsAt, active: ["under_review", "urgent_review", "approved"].includes(row.status ?? ""), revokedAt: row.revokedAt?.toISOString() ?? null }, hasScreenshot: !!row.screenshotPath || !!row.screenshotUrl, screenshotUrl: legacy ? row.screenshotUrl : undefined, adminNote: row.adminNote };
    }));
    return apiOk({ items, nextCursor: hasMore ? page.at(-1)?.id ?? null : null });
  } catch (err) { console.error("admin payment list failed", err); return apiError(503, "try_again", "Unable to load payments."); }
}

export async function POST(req: NextRequest) {
  const auth = await authorizePaymentAdmin(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  if (!body || !Number.isSafeInteger(Number(body.paymentId)) || !["verify", "reject"].includes(body.action)) return apiError(400, "invalid_input", "Invalid legacy payment action.");
  const id = Number(body.paymentId);
  try {
    const [row] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
    if (!row) return apiError(404, "not_found", "Payment not found.");
    if (row.status !== "pending") return apiError(410, "invalid_input", "Use the new payment review endpoints.");
    const at = new Date();
    const approved = body.action === "verify";
    const [updated] = await db.update(payments).set(approved ? { status: "approved", approvedAt: at, approvedBy: auth.adminUid, grantStartsAt: at } : { status: "rejected", verifiedAt: at, verifiedBy: auth.adminUid })
      .where(and(eq(payments.id, id), eq(payments.status, "pending"))).returning();
    if (!updated) return apiError(409, "conflict", "Payment status has changed.");
    await logPaymentAdmin(auth.adminUid, approved ? "payment_approve_legacy" : "payment_reject_legacy", row.uid, { paymentId: id });
    if (approved) await createPaymentGrant({ uid: row.uid, paymentId: id, startsAt: at.getTime() });
    return apiOk({ success: true, status: updated.status });
  } catch (err) { console.error("legacy payment action failed", err); return apiError(503, "try_again", "Unable to update payment."); }
}
