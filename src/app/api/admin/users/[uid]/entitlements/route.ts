import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api-errors";
import { getEntitlement } from "@/lib/entitlement";
import { authorizePaymentAdmin, logPaymentAdmin } from "@/lib/payment-admin";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest, context: { params: { uid: string } }) {
  const auth = await authorizePaymentAdmin(req);
  if (!auth.ok) return auth.response;
  const uid = context.params.uid;
  if (!uid || uid.length > 100 || /[.#$\[\]]/.test(uid)) return apiError(400, "invalid_input", "Invalid user id.");
  try {
    const result = await getEntitlement(uid);
    await logPaymentAdmin(auth.adminUid, "entitlements_view", uid, {});
    return apiOk({ uid, effectivePlan: result.effectivePlan, sources: result.sources.map((source) => ({ ...source, lifetime: source.type === "payment" && source.expiresAt === null, revokedAt: null, active: true })) });
  } catch (err) { console.error("entitlement lookup failed", err); return apiError(503, "try_again", "Unable to load user entitlements."); }
}
