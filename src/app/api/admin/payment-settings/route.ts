import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { paymentSettings } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { authorizePaymentAdmin, logPaymentAdmin } from "@/lib/payment-admin";
import { isValidPayeeName, isValidVpa } from "@/lib/upi";
import { sendPaymentOwnerAlert } from "@/lib/payment-alerts";

export const dynamic = "force-dynamic";
const schema = z.object({ upiId: z.string().trim().max(100), payeeName: z.string().trim().max(50), isActive: z.boolean() }).strict();
const mask = (value: string | null | undefined) => value ? `${value.slice(0, 2)}***@${value.split("@")[1] ?? "***"}` : null;

export async function GET(req: NextRequest) {
  const auth = await authorizePaymentAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const [row] = await db.select().from(paymentSettings).where(eq(paymentSettings.id, 1)).limit(1);
    return apiOk({ upiId: row?.upiId ?? null, payeeName: row?.payeeName ?? null, isActive: row?.isActive ?? false, updatedAt: row?.updatedAt?.toISOString() ?? null, updatedBy: row?.updatedBy ?? null });
  } catch { return apiError(503, "try_again", "Unable to load payment settings."); }
}

export async function PUT(req: NextRequest) {
  const auth = await authorizePaymentAdmin(req);
  if (!auth.ok) return auth.response;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "invalid_input", "Invalid payment settings.");
  const { upiId, payeeName, isActive } = parsed.data;
  if ((isActive && (!isValidVpa(upiId) || !isValidPayeeName(payeeName))) || (upiId !== "" && !isValidVpa(upiId)) || (payeeName !== "" && !isValidPayeeName(payeeName))) return apiError(400, "invalid_input", "Enter a valid UPI ID and payee name.");
  try {
    const [old] = await db.select().from(paymentSettings).where(eq(paymentSettings.id, 1)).limit(1);
    const now = new Date();
    await db.insert(paymentSettings).values({ id: 1, upiId: upiId || null, payeeName: payeeName || null, isActive, updatedBy: auth.adminUid, updatedAt: now })
      .onConflictDoUpdate({ target: paymentSettings.id, set: { upiId: upiId || null, payeeName: payeeName || null, isActive, updatedBy: auth.adminUid, updatedAt: now } });
    await logPaymentAdmin(auth.adminUid, "payment_settings_update", null, { oldUpiId: mask(old?.upiId), newUpiId: mask(upiId || null), isActive });
    if ((old?.upiId ?? "") !== upiId) {
      void sendPaymentOwnerAlert("JustKnown UPI payment settings changed", `The payment UPI ID changed from ${mask(old.upiId)} to ${mask(upiId)} by admin ${auth.adminUid}.`)
        .catch((err) => console.error("UPI settings alert failed", err));
    }
    return apiOk({ upiId: upiId || null, payeeName: payeeName || null, isActive, updatedAt: now.toISOString(), updatedBy: auth.adminUid });
  } catch (err) { console.error("payment settings update failed", err); return apiError(503, "try_again", "Unable to save payment settings."); }
}
