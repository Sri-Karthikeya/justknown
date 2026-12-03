import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { payments } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { adminDb } from "@/lib/firebase-admin";
import { getEntitlement } from "@/lib/entitlement";
import { signedProofUrl } from "@/lib/payment-storage";
import { authorizePaymentAdmin, logPaymentAdmin } from "@/lib/payment-admin";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest, context: { params: { id: string } }) {
  const auth = await authorizePaymentAdmin(req);
  if (!auth.ok) return auth.response;
  const id = Number(context.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return apiError(400, "invalid_input", "Invalid payment id.");
  try {
    const [row] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
    if (!row) return apiError(404, "not_found", "Payment not found.");
    const [profile, entitlement] = await Promise.all([adminDb.ref(`2027users/${row.uid}/profile`).get(), getEntitlement(row.uid)]);
    const legacy = ["pending", "verified", "rejected"].includes(row.status ?? "");
    const screenshotUrl = row.screenshotPath ? await signedProofUrl(row.screenshotPath, 300) : legacy ? row.screenshotUrl : null;
    await logPaymentAdmin(auth.adminUid, "payment_proof_view", row.uid, { paymentId: id });
    return apiOk({ payment: { id, status: row.status, legacy, reference: row.reference, plan: row.planType, expectedAmount: row.amount, email: row.email, submittedAt: row.submittedAt?.toISOString() ?? null, payeeUpiSnapshot: row.payeeUpiSnapshot, screenshotUrl, ocr: { status: row.ocrStatus, amount: row.ocrAmountPaise == null ? null : row.ocrAmountPaise / 100, candidates: row.ocrCandidates ?? [], confidence: row.ocrConfidence, ms: row.ocrMs, engine: row.ocrEngine }, adminNote: row.adminNote, reviewHistory: { approvedAt: row.approvedAt?.toISOString() ?? null, approvedBy: row.approvedBy, revokedAt: row.revokedAt?.toISOString() ?? null, revokedBy: row.revokedBy, revokeReason: row.revokeReason }, user: { uid: row.uid, ...(profile.exists() ? profile.val() : {}) } }, entitlements: entitlement, supportChatPath: `support_chats/threads/${row.uid}` });
  } catch (err) { console.error("admin payment detail failed", err); return apiError(503, "try_again", "Unable to load payment details."); }
}
