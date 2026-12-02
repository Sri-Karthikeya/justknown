import { PLAN_HIERARCHY, type PlanType, type PlatformConfig } from "@/types";

export type EntitlementSource =
  | { type: "plan"; plan: PlanType; expiresAt: number }
  | { type: "trial"; plan: "plus"; expiresAt: number }
  | {
      type: "payment";
      plan: "plus";
      paymentId: number;
      startsAt: number;
      expiresAt: number | null;
    };

export interface Entitlement {
  storedPlan: PlanType;
  planExpiresAt: number | null;
  trial: { active: boolean; used: boolean; expiresAt: number | null };
  sources: EntitlementSource[];
  plusUntil: number | null;
  plusLifetime: boolean;
  effectivePlan: PlanType;
}

export const EMPTY_ENTITLEMENT: Entitlement = {
  storedPlan: "free",
  planExpiresAt: null,
  trial: { active: false, used: false, expiresAt: null },
  sources: [],
  plusUntil: null,
  plusLifetime: false,
  effectivePlan: "free",
};

const VALID_PLANS = new Set<PlanType>(["free", "basic", "plus", "pro"]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function finiteNumber(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

export function computeEntitlement(
  planNode: unknown,
  trialNode: unknown,
  grantsNode: unknown,
  config: PlatformConfig,
  now: number
): Entitlement {
  const sources: EntitlementSource[] = [];
  let storedPlan: PlanType = "free";
  let planExpiresAt: number | null = null;
  let trialExpiresAt: number | null = null;
  let trialActive = false;

  const plan = asRecord(planNode);
  if (plan && typeof plan.type === "string" && VALID_PLANS.has(plan.type as PlanType)) {
    const expiresAt = finiteNumber(plan.expiresAt);
    if (expiresAt !== null && expiresAt > now) {
      storedPlan = plan.type as PlanType;
      planExpiresAt = expiresAt;
      sources.push({ type: "plan", plan: storedPlan, expiresAt });
    }
  }

  const trial = asRecord(trialNode);
  const rawTrialExpiry = finiteNumber(trial?.expiresAt);
  if (rawTrialExpiry !== null) trialExpiresAt = rawTrialExpiry;
  if (
    trial?.plan === "plus" &&
    rawTrialExpiry !== null &&
    rawTrialExpiry > now &&
    config.plans.plus !== false
  ) {
    trialActive = true;
    sources.push({ type: "trial", plan: "plus", expiresAt: rawTrialExpiry });
  }

  let plusLifetime = false;
  const grants = asRecord(grantsNode);
  for (const [key, rawGrant] of Object.entries(grants ?? {})) {
    const grant = asRecord(rawGrant);
    if (!grant || grant.plan !== "plus" || grant.revokedAt != null) continue;

    const startsAt = finiteNumber(grant.startsAt ?? grant.startedAt);
    const paymentId = finiteNumber(grant.paymentId ?? key);
    const rawExpiresAt = grant.expiresAt;
    const isLifetime = grant.lifetime === true || rawExpiresAt == null;
    const expiresAt = isLifetime
      ? null
      : typeof rawExpiresAt === "number" && Number.isFinite(rawExpiresAt)
        ? rawExpiresAt
        : null;

    if (
      startsAt === null ||
      paymentId === null ||
      startsAt > now ||
      (!isLifetime && (expiresAt === null || expiresAt <= now))
    ) {
      continue;
    }

    sources.push({ type: "payment", plan: "plus", paymentId, startsAt, expiresAt });
    if (isLifetime) plusLifetime = true;
  }

  let effectivePlan: PlanType = "free";
  let plusUntil: number | null = null;
  for (const source of sources) {
    if (PLAN_HIERARCHY[source.plan] > PLAN_HIERARCHY[effectivePlan]) {
      effectivePlan = source.plan;
    }
    if ((source.plan === "plus" || source.plan === "pro") && source.expiresAt !== null) {
      plusUntil = Math.max(plusUntil ?? 0, source.expiresAt);
    }
  }

  return {
    storedPlan,
    planExpiresAt,
    trial: {
      active: trialActive,
      used: trialNode !== null && trialNode !== undefined,
      expiresAt: trialExpiresAt,
    },
    sources,
    plusUntil,
    plusLifetime,
    effectivePlan,
  };
}
