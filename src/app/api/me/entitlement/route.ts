export const dynamic = "force-dynamic";

import { eq, or } from "drizzle-orm";
import { NextRequest } from "next/server";
import { trialClaims } from "@/db/schema";
import { db } from "@/lib/db";
import { adminAuth } from "@/lib/firebase-admin";
import { apiError, apiOk } from "@/lib/api-errors";
import { getEntitlement } from "@/lib/entitlement";
import { getServerPlatformConfigCached } from "@/lib/platform-config-server";
import { requireUser } from "@/lib/require-user";
import { getClientIp, hmacHex, rateLimit } from "@/lib/rate-limit";
import { clampTrialHours, normalizeEmail } from "@/lib/trial";
import { PLAN_HIERARCHY, type PlanType } from "@/types";

function rateLimitFailure(retryAfterSec: number) {
  return apiError(429, "rate_limited", "Too many requests. Try again shortly.", {
    "Retry-After": String(retryAfterSec),
  });
}

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;

  const limit = await rateLimit({
    key: `entitlement:${auth.uid}`,
    limit: 120,
    windowSec: 60,
    failClosed: false,
  });
  if (!limit.ok) return rateLimitFailure(limit.retryAfterSec);

  try {
    const [entitlement, config, user] = await Promise.all([
      getEntitlement(auth.uid),
      getServerPlatformConfigCached(),
      adminAuth.getUser(auth.uid),
    ]);

    let emailHash: string | null = null;
    if (user.email) emailHash = hmacHex(normalizeEmail(user.email));
    const claimFilters = [eq(trialClaims.uid, auth.uid)];
    if (emailHash) claimFilters.push(eq(trialClaims.emailHash, emailHash));
    const existingClaims = await db
      .select({ id: trialClaims.id })
      .from(trialClaims)
      .where(claimFilters.length === 1 ? claimFilters[0] : or(...claimFilters));

    const trialEnabled = config.trial?.enabled === true && config.plans.plus !== false;
    const alreadyPlus = entitlement.sources.some(
      (source) =>
        (source.type === "plan" || source.type === "payment") &&
        PLAN_HIERARCHY[source.plan as PlanType] >= PLAN_HIERARCHY.plus
    );
    const used = entitlement.trial.used || existingClaims.length > 0;
    const trialEligibility = !trialEnabled
      ? "disabled"
      : used
        ? "used"
        : alreadyPlus
          ? "already_plus"
          : !user.emailVerified
            ? "needs_email_verification"
            : "eligible";

    return apiOk({
      effectivePlan: entitlement.effectivePlan,
      storedPlan: entitlement.storedPlan,
      planExpiresAt: entitlement.planExpiresAt,
      trial: {
        ...entitlement.trial,
        used,
      },
      emailVerified: user.emailVerified,
      plusUntil: entitlement.plusUntil,
      plusLifetime: entitlement.plusLifetime,
      sources: entitlement.sources,
      trialEligibility,
      trialHours: clampTrialHours(config.trial?.hours),
    });
  } catch (err) {
    console.error("/api/me/entitlement failed:", err);
    return apiError(503, "try_again", "Unable to load your access right now.");
  }
}
