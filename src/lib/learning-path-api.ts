import { NextRequest } from "next/server";
import { PLAN_HIERARCHY, type PlanType } from "@/types";
import type { Entitlement } from "@/lib/entitlement";
import { apiError } from "@/lib/api-errors";
import { requireUser } from "@/lib/require-user";
import { hmacHex, rateLimit, type RateLimitResult } from "@/lib/rate-limit";

export const LEARNING_PATH_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Vary: "Authorization",
} as const;

export async function requireLearningUser(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) {
    auth.response.headers.set("Vary", "Authorization");
    return auth;
  }
  return auth;
}

export function canOpenLearningPath(entitlement: Entitlement, isFreePreview: boolean): boolean {
  return PLAN_HIERARCHY[entitlement.effectivePlan] >= PLAN_HIERARCHY.plus || isFreePreview;
}

export function plusEntitled(plan: PlanType): boolean {
  return PLAN_HIERARCHY[plan] >= PLAN_HIERARCHY.plus;
}

export async function checkLearningRateLimit(options: {
  uid: string;
  key: string;
  limit: number;
  windowSec: number;
  failClosed: boolean;
  logLabel: string;
}) {
  const result = await rateLimit({
    key: () => hmacHex(`${options.key}:${options.uid}`),
    limit: options.limit,
    windowSec: options.windowSec,
    failClosed: options.failClosed,
  });
  if (result.ok) return null;
  return learningRateLimitResponse(result, options.logLabel);
}

export function learningRateLimitResponse(result: RateLimitResult, logLabel: string) {
  const headers = { ...LEARNING_PATH_HEADERS, "Retry-After": String(result.retryAfterSec) };
  if (result.reason === "unavailable") {
    console.error(`${logLabel}: rate-limit service unavailable`);
    return apiError(503, "try_again", "Please try again shortly", headers);
  }
  console.warn(`${logLabel}: rate limit reached`);
  return apiError(429, "rate_limited", "Too many requests. Please try again later.", headers);
}
