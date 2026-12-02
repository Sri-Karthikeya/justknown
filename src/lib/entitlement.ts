import { adminDb } from "@/lib/firebase-admin";
import { getServerPlatformConfigCached } from "@/lib/platform-config-server";
import {
  EMPTY_ENTITLEMENT,
  computeEntitlement,
  type Entitlement,
} from "@/lib/entitlement-core";

export { computeEntitlement } from "@/lib/entitlement-core";
export type { Entitlement, EntitlementSource } from "@/lib/entitlement-core";

export async function getEntitlement(uid: string | null): Promise<Entitlement> {
  if (!uid) return { ...EMPTY_ENTITLEMENT, trial: { ...EMPTY_ENTITLEMENT.trial }, sources: [] };

  try {
    const [planSnapshot, trialSnapshot, grantsSnapshot, config] = await Promise.all([
      adminDb.ref(`2027users/${uid}/plan`).get(),
      adminDb.ref(`2027users/${uid}/trial`).get(),
      adminDb.ref(`2027users/${uid}/grants`).get(),
      getServerPlatformConfigCached(),
    ]);
    return computeEntitlement(
      planSnapshot.exists() ? planSnapshot.val() : null,
      trialSnapshot.exists() ? trialSnapshot.val() : null,
      grantsSnapshot.exists() ? grantsSnapshot.val() : null,
      config,
      Date.now()
    );
  } catch (err) {
    console.error("getEntitlement failed, failing closed to 'free':", err);
    return { ...EMPTY_ENTITLEMENT, trial: { ...EMPTY_ENTITLEMENT.trial }, sources: [] };
  }
}
