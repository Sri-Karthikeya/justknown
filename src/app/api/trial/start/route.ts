export const dynamic = "force-dynamic";

import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { trialClaims } from "@/db/schema";
import { db } from "@/lib/db";
import { apiError, apiOk } from "@/lib/api-errors";
import { getEntitlement } from "@/lib/entitlement";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { getServerPlatformConfigCached } from "@/lib/platform-config-server";
import { requireUser } from "@/lib/require-user";
import { getClientIp, hmacHex, rateLimit } from "@/lib/rate-limit";
import { clampTrialHours, normalizeEmail } from "@/lib/trial";
import { PLAN_HIERARCHY, type PlanType } from "@/types";

function rateLimitResponse(reason: "limit" | "unavailable" | undefined, retryAfterSec: number) {
  if (reason === "unavailable") {
    console.error("Trial rate limit unavailable; verify TRIAL_HMAC_SECRET and database connectivity.");
    return apiError(503, "try_again", "Unable to start your trial right now.");
  }
  return apiError(429, "rate_limited", "Too many attempts. Try again later.", {
    "Retry-After": String(retryAfterSec),
  });
}

async function syncTrial(uid: string, claim: typeof trialClaims.$inferSelect) {
  const startedAt = claim.startedAt.getTime();
  const expiresAt = claim.expiresAt.getTime();
  await adminDb.ref(`2027users/${uid}/trial`).set({
    plan: "plus",
    startedAt,
    expiresAt,
    claimId: claim.id,
  });
  await db
    .update(trialClaims)
    .set({ firebaseSyncedAt: new Date() })
    .where(eq(trialClaims.id, claim.id));
  return { plan: "plus" as const, startedAt, expiresAt };
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req, { fresh: true });
  if (!auth.ok) return auth.response;

  try {
    const uidLimit = await rateLimit({
      key: `trial:uid:${auth.uid}`,
      limit: 5,
      windowSec: 3600,
      failClosed: true,
    });
    if (!uidLimit.ok) return rateLimitResponse(uidLimit.reason, uidLimit.retryAfterSec);

    const ipLimit = await rateLimit({
      key: () => `trial:ip:${hmacHex(getClientIp(req))}`,
      limit: 40,
      windowSec: 3600,
      failClosed: true,
    });
    if (!ipLimit.ok) return rateLimitResponse(ipLimit.reason, ipLimit.retryAfterSec);

    const config = await getServerPlatformConfigCached();
    if (config.trial?.enabled !== true) {
      return apiError(403, "trial_disabled", "The free trial is not available right now.");
    }
    if (config.plans.plus === false) {
      return apiError(403, "plan_unavailable", "Plus is not available right now.");
    }

    const user = await adminAuth.getUser(auth.uid);
    if (!user.email) return apiError(400, "invalid_input", "A valid email is required.");
    if (!user.emailVerified) {
      return apiError(403, "email_not_verified", "Please verify your email first.");
    }

    const entitlement = await getEntitlement(auth.uid);
    const alreadyPlus = entitlement.sources.some(
      (source) =>
        (source.type === "plan" || source.type === "payment") &&
        PLAN_HIERARCHY[source.plan as PlanType] >= PLAN_HIERARCHY.plus
    );
    if (alreadyPlus) {
      return apiError(409, "already_plus", "Your account already has Plus access.");
    }

    const emailHash = hmacHex(normalizeEmail(user.email));
    const ipHash = hmacHex(getClientIp(req));
    const hours = clampTrialHours(config.trial?.hours);
    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + hours * 60 * 60 * 1000);
    const [claim] = await db
      .insert(trialClaims)
      .values({
        uid: auth.uid,
        emailHash,
        plan: "plus",
        startedAt,
        expiresAt,
        ipHash,
      })
      .onConflictDoNothing()
      .returning();

    let activeClaim = claim;
    if (!activeClaim) {
      const [existingByUid] = await db
        .select()
        .from(trialClaims)
        .where(eq(trialClaims.uid, auth.uid))
        .limit(1);

      if (!existingByUid || existingByUid.expiresAt.getTime() <= Date.now()) {
        return apiError(409, "trial_used", "This account has already used its free trial.");
      }
      activeClaim = existingByUid;
    }

    let trial;
    try {
      trial = await syncTrial(auth.uid, activeClaim);
    } catch (err) {
      console.error("Trial claim Firebase sync failed:", err);
      return apiError(503, "try_again", "Unable to start your trial right now.");
    }

    if (claim) {
      void adminDb
        .ref(`2027users/${auth.uid}/notifications`)
        .push({
          type: "trial_started",
          message: "Your Plus trial is active",
          createdAt: Date.now(),
          read: false,
        })
        .catch(() => {});
      console.info("Plus trial started", { uid: auth.uid });
    }

    return apiOk({ trial, entitlement: await getEntitlement(auth.uid) });
  } catch (err) {
    console.error("/api/trial/start failed:", err);
    return apiError(503, "try_again", "Unable to start your trial right now.");
  }
}
