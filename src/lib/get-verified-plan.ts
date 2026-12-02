import type { NextRequest } from "next/server";
import { adminDb, extractToken, verifyIdToken } from "@/lib/firebase-admin";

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
export async function getVerifiedPlan(uid: string | null): Promise<string> {
  if (!uid) return "free";

  try {
    const planSnap = await adminDb.ref(`2027users/${uid}/plan`).get();
    if (!planSnap.exists()) return "free";

    const value = planSnap.val();
    const expiresAt = typeof value?.expiresAt === "number"
      ? value.expiresAt
      : Number(value?.expiresAt);
    const planType = typeof value?.type === "string" ? value.type : "free";

    return Number.isFinite(expiresAt) && Date.now() < expiresAt
      ? planType
      : "free";
  } catch (err) {
    console.error("getVerifiedPlan failed, failing closed to 'free':", err);
    return "free";
  }
}
