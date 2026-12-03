import { NextRequest } from "next/server";
import { extractToken, isAdmin, verifyIdToken } from "@/lib/firebase-admin";
import { apiError } from "@/lib/api-errors";
import { adminLogs } from "@/db/schema";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

export async function authorizePaymentAdmin(req: NextRequest) {
  const token = extractToken(req.headers.get("authorization"));
  if (!token) return { ok: false as const, response: apiError(401, "unauthorized", "Authentication required.") };
  let adminUid: string;
  try { adminUid = (await verifyIdToken(token, true)).uid; }
  catch { return { ok: false as const, response: apiError(401, "unauthorized", "Authentication required.") }; }
  if (!(await isAdmin(adminUid))) return { ok: false as const, response: apiError(403, "forbidden", "Admin access required.") };
  const limit = await rateLimit({ key: `admin:payments:${adminUid}`, limit: 120, windowSec: 60, failClosed: true });
  if (!limit.ok) return { ok: false as const, response: apiError(limit.reason === "unavailable" ? 503 : 429, limit.reason === "unavailable" ? "try_again" : "rate_limited", "Unable to process admin request.") };
  return { ok: true as const, adminUid };
}

export async function logPaymentAdmin(adminUid: string, action: string, targetUid: string | null, metadata: unknown) {
  await db.insert(adminLogs).values({ adminUid, action, targetUid, metadata: JSON.stringify(metadata) });
}
