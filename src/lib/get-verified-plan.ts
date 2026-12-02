import type { NextRequest } from "next/server";
import { extractToken, verifyIdToken } from "@/lib/firebase-admin";
import { getEntitlement } from "@/lib/entitlement";
import type { PlanType } from "@/types";

/** Resolve an optional bearer token to a uid; absent or invalid tokens are anonymous. */
export async function getOptionalUid(req: NextRequest): Promise<string | null> {
  const token = extractToken(req.headers.get("authorization"));
  if (!token) return null;

  try {
    const { uid } = await verifyIdToken(token);
    return uid;
  } catch {
    return null;
  }
}

/**
 * Returns the user's currently active plan from Firebase.
 * Access decisions must fail closed when the lookup is unavailable.
 */
export async function getVerifiedPlan(uid: string | null): Promise<PlanType> {
  return (await getEntitlement(uid)).effectivePlan;
}
