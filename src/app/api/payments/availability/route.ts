import { NextRequest } from "next/server";
import { paymentSettings } from "@/db/schema";
import { db } from "@/lib/db";
import { apiOk } from "@/lib/api-errors";
import { getClientIp, hmacHex, rateLimit } from "@/lib/rate-limit";
import { isValidPayeeName, isValidVpa } from "@/lib/upi";
import { isPaymentStorageConfigured } from "@/lib/payment-storage";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const limit = await rateLimit({ key: () => `pay:availability:${hmacHex(getClientIp(req))}`, limit: 60, windowSec: 60, failClosed: false });
  if (!limit.ok) return apiOk({ available: false });
  try {
    const [settings] = await db.select({ upiId: paymentSettings.upiId, payeeName: paymentSettings.payeeName, isActive: paymentSettings.isActive }).from(paymentSettings).limit(1);
    const storageReady = isPaymentStorageConfigured();
    return apiOk({ available: storageReady && settings?.isActive === true && !!settings.upiId && !!settings.payeeName && isValidVpa(settings.upiId) && isValidPayeeName(settings.payeeName) });
  } catch {
    return apiOk({ available: false });
  }
}
