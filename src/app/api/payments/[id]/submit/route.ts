import { and, eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { payments } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { ensurePaymentGrant, createPaymentGrant } from "@/lib/grants";
import { normalizeProof, MAX_UPLOAD_BYTES } from "@/lib/image-validate";
import { extractAmount } from "@/lib/ocr/amount";
import { saveProof, deleteProof } from "@/lib/payment-storage";
import { sendPaymentOwnerAlert } from "@/lib/payment-alerts";
import { requireUser } from "@/lib/require-user";
import { getClientIp, hmacHex, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";
function rateError(retry: number) { return apiError(429, "rate_limited", "Too many payment submissions. Try again later.", { "Retry-After": String(retry) }); }

export async function POST(req: NextRequest, context: { params: { id: string } }) {
  const auth = await requireUser(req, { fresh: true });
  if (!auth.ok) return auth.response;
  const userLimit = await rateLimit({ key: `pay:submit:${auth.uid}`, limit: 5, windowSec: 3600, failClosed: true });
  const ipLimit = await rateLimit({ key: () => `pay:submit:ip:${hmacHex(getClientIp(req))}`, limit: 30, windowSec: 3600, failClosed: true });
  if (!userLimit.ok || !ipLimit.ok) {
    if (userLimit.reason === "unavailable" || ipLimit.reason === "unavailable") return apiError(503, "try_again", "Unable to submit payment right now.");
    return rateError(Math.max(userLimit.retryAfterSec, ipLimit.retryAfterSec));
  }
  const id = Number(context.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return apiError(400, "invalid_input", "Invalid payment session.");
  const [row] = await db.select().from(payments).where(and(eq(payments.id, id), eq(payments.uid, auth.uid))).limit(1);
  if (!row) return apiError(404, "not_found", "Payment session not found.");
  if (["under_review", "urgent_review", "approved"].includes(row.status ?? "")) {
    try { await ensurePaymentGrant(row); return apiOk({ result: "activated", review: row.status === "urgent_review", plan: "plus", lifetime: true }); }
    catch { return apiError(503, "try_again", "Payment saved. Retry to finish activating Plus."); }
  }
  if (row.status === "revoked") return apiError(409, "conflict", "This payment was revoked.");
  if (row.status !== "awaiting_payment") return apiError(409, "conflict", "This payment session cannot be submitted.");

  let path: string | null = null;
  try {
    const form = await req.formData();
    const file = form.get("screenshot");
    if (!(file instanceof File) || file.size < 1 || file.size > MAX_UPLOAD_BYTES) return apiError(400, "invalid_input", "Upload a clear screenshot image.");
    const webp = await normalizeProof(Buffer.from(await file.arrayBuffer()));
    const [ocr] = await Promise.all([
      extractAmount(webp, row.amount),
      saveProof(row.id, webp).then((savedPath) => { path = savedPath; }),
    ]);
    if (!path) return apiError(502, "try_again", "Could not store the screenshot. Please retry.");
    const category = ocr.status === "matched" ? "under_review" : "urgent_review";
    const startsAt = new Date();
    const [updated] = await db.update(payments).set({ status: category, screenshotPath: path, screenshotBytes: webp.length, ocrStatus: ocr.status, ocrAmountPaise: ocr.amountPaise, ocrCandidates: ocr.candidatesRupees.slice(0, 5), ocrConfidence: ocr.confidence === null ? null : Math.round(ocr.confidence), ocrMs: ocr.ms, ocrEngine: ocr.engine, submittedAt: startsAt, grantStartsAt: startsAt })
      .where(and(eq(payments.id, id), eq(payments.uid, auth.uid), eq(payments.status, "awaiting_payment"))).returning();
    if (!updated) { await deleteProof(path); return apiError(409, "conflict", "This payment session was already submitted."); }
    try { await createPaymentGrant({ uid: auth.uid, paymentId: id, startsAt: startsAt.getTime() }); }
    catch { return apiError(503, "try_again", "Payment saved. Retry to finish activating Plus."); }
    if (category === "urgent_review") {
      void sendPaymentOwnerAlert("JustKnown: payment needs urgent review", `Payment ${row.reference ?? row.id} needs manual bank verification. Expected amount: INR ${row.amount}.`)
        .catch((err) => console.error("urgent payment alert failed", err));
    }
    return apiOk({ result: "activated", review: category === "urgent_review", plan: "plus", lifetime: true });
  } catch (err) {
    if (path) await deleteProof(path);
    console.error("POST /api/payments/[id]/submit failed", err);
    return apiError(502, "try_again", "Something went wrong. Please try again.");
  }
}
