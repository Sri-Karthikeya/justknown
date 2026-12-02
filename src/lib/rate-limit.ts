import { createHmac } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { rateLimits } from "@/db/schema";
import { getRateLimitWindow } from "@/lib/rate-limit-core";

export { getRateLimitWindow } from "@/lib/rate-limit-core";

export interface RateLimitOptions {
  key: string | (() => string);
  limit: number;
  windowSec: number;
  failClosed: boolean;
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
  reason?: "limit" | "unavailable";
}

export async function rateLimit({
  key,
  limit,
  windowSec,
  failClosed,
}: RateLimitOptions): Promise<RateLimitResult> {
  const { windowStart, retryAfterSec } = getRateLimitWindow(Date.now(), windowSec);

  try {
    const resolvedKey = typeof key === "function" ? key() : key;
    const [row] = await db
      .insert(rateLimits)
      .values({ key: resolvedKey, windowStart, count: 1 })
      .onConflictDoUpdate({
        target: [rateLimits.key, rateLimits.windowStart],
        set: { count: sql`${rateLimits.count} + 1` },
      })
      .returning({ count: rateLimits.count });

    const count = row?.count ?? limit + 1;
    if (Math.random() < 1 / 200) {
      void db
        .delete(rateLimits)
        .where(lt(rateLimits.windowStart, new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)))
        .catch(() => {});
    }

    return {
      ok: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfterSec,
      reason: count <= limit ? undefined : "limit",
    };
  } catch {
    return {
      ok: !failClosed,
      remaining: failClosed ? 0 : limit,
      retryAfterSec,
      reason: failClosed ? "unavailable" : undefined,
    };
  }
}

export function getClientIp(req: Request): string {
  const forwardedFor = req.headers.get("x-forwarded-for");
  const firstForwardedIp = forwardedFor?.split(",", 1)[0]?.trim();
  if (firstForwardedIp) return firstForwardedIp;

  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

export function hmacHex(value: string): string {
  const secret = process.env.TRIAL_HMAC_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("TRIAL_HMAC_SECRET must be configured with at least 32 characters");
  }
  return createHmac("sha256", secret).update(value, "utf8").digest("hex");
}
