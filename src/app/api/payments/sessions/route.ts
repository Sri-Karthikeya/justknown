import { NextRequest } from "next/server";
import { and, eq, lt } from "drizzle-orm";
import { z } from "zod";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { paymentSettings, payments } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { hasActivePaymentGrant } from "@/lib/grants";
import { requireUser } from "@/lib/require-user";
import { getClientIp, hmacHex, rateLimit } from "@/lib/rate-limit";
import { buildUpiUri, createPaymentReference, isValidPayeeName, isValidVpa } from "@/lib/upi";
import { isPaymentStorageConfigured } from "@/lib/payment-storage";

export const dynamic = "force-dynamic";
const sessionBody = z.object({ plan: z.literal("plus") }).strict();

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, { fresh: true });
  if (!auth.ok) return auth.response;
  const limit = await rateLimit({ key: `pay:sess:${auth.uid}`, limit: 10, windowSec: 3600, failClosed: true });
  if (!limit.ok) return apiError(limit.reason === "unavailable" ? 503 : 429, limit.reason === "unavailable" ? "try_again" : "rate_limited", "Unable to start payment right now.");
  const input = sessionBody.safeParse(await req.json().catch(() => null));
  if (!input.success) return apiError(400, "invalid_input", "Invalid payment request.");
  try {
    const user = await adminAuth.getUser(auth.uid);
    if (!user.email) return apiError(400, "invalid_input", "Your account needs an email address.");
    if (!user.emailVerified) return apiError(403, "email_not_verified", "Verify your email before paying.");
    const configSnapshot = await adminDb.ref("platform_config").get();
    if (!configSnapshot.exists()) return apiError(503, "payments_unavailable", "Payments are not configured.");
    const config = configSnapshot.val();
    if (config?.plans?.plus === false) return apiError(403, "plan_unavailable", "Plus payments are unavailable.");
    const price = config?.pricing?.plus;
    if (!Number.isInteger(price) || price < 1 || price > 100000) return apiError(503, "payments_unavailable", "Payments are not configured.");
    const [settings] = await db.select().from(paymentSettings).limit(1);
    if (!settings?.isActive || !settings.upiId || !settings.payeeName || !isValidVpa(settings.upiId) || !isValidPayeeName(settings.payeeName)) return apiError(503, "payments_unavailable", "Payments are not configured.");
    if (!isPaymentStorageConfigured()) return apiError(503, "payments_unavailable", "Payments are not configured.");
    if (await hasActivePaymentGrant(auth.uid)) return apiError(409, "already_plus", "You already have Plus access.");
    const now = new Date();
    await db.update(payments).set({ status: "expired" }).where(and(eq(payments.uid, auth.uid), eq(payments.status, "awaiting_payment"), lt(payments.sessionExpiresAt, now)));
    const [open] = await db.select().from(payments).where(and(eq(payments.uid, auth.uid), eq(payments.status, "awaiting_payment"))).limit(1);
    if (open && open.amount === price && open.payeeUpiSnapshot === settings.upiId && open.reference) {
      return apiOk({ paymentId: open.id, reference: open.reference, amount: open.amount, payeeName: settings.payeeName, upiId: settings.upiId, upiUri: buildUpiUri({ vpa: settings.upiId, payeeName: settings.payeeName, amountInr: open.amount, note: `JK PLUS ${open.reference.slice(2)}` }), expiresAt: open.sessionExpiresAt?.toISOString() });
    }
    if (open) await db.update(payments).set({ status: "expired" }).where(and(eq(payments.id, open.id), eq(payments.status, "awaiting_payment")));
    const ipHash = hmacHex(getClientIp(req));
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const reference = createPaymentReference();
      try {
        const [created] = await db.insert(payments).values({ uid: auth.uid, email: user.email, planType: "plus", amount: price, status: "awaiting_payment", reference, payeeUpiSnapshot: settings.upiId, sessionExpiresAt: new Date(now.getTime() + 30 * 60 * 1000), ipHash }).returning({ id: payments.id });
        return apiOk({ paymentId: created.id, reference, amount: price, payeeName: settings.payeeName, upiId: settings.upiId, upiUri: buildUpiUri({ vpa: settings.upiId, payeeName: settings.payeeName, amountInr: price, note: `JK PLUS ${reference.slice(2)}` }), expiresAt: new Date(now.getTime() + 30 * 60 * 1000).toISOString() }, 201);
      } catch (err) {
        if ((err as { code?: string }).code !== "23505") throw err;
        if (attempt === 2) return apiError(409, "conflict", "A payment session could not be created. Please retry.");
      }
    }
    return apiError(409, "conflict", "A payment session could not be created. Please retry.");
  } catch (err) {
    console.error("POST /api/payments/sessions failed", err);
    return apiError(503, "try_again", "Unable to start payment right now.");
  }
}
