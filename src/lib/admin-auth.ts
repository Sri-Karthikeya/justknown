import { timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { apiError } from "@/lib/api-errors";
import { extractToken, isAdmin, verifyIdToken } from "@/lib/firebase-admin";

type AdminResult =
  | { ok: true; adminUid: string; via: "claim" | "secret" }
  | { ok: false; response: Response };

export async function requireAdmin(
  req: NextRequest,
  opts: { allowSecret?: boolean } = {}
): Promise<AdminResult> {
  const token = extractToken(req.headers.get("authorization"));
  if (token) {
    try {
      const decoded = await verifyIdToken(token, true);
      if (await isAdmin(decoded.uid)) {
        return { ok: true, adminUid: decoded.uid, via: "claim" };
      }
    } catch {
      // An invalid or revoked token may still use the explicitly allowed
      // migration secret path below.
    }
  }

  const configuredSecret = process.env.ADMIN_SECRET;
  const allowSecret = opts.allowSecret !== false;
  if (
    allowSecret &&
    process.env.ADMIN_SECRET_ENABLED !== "false" &&
    configuredSecret &&
    configuredSecret.length >= 24
  ) {
    const suppliedSecret = req.headers.get("x-admin-secret") ?? "";
    const expected = Buffer.from(configuredSecret, "utf8");
    const supplied = Buffer.from(suppliedSecret, "utf8");
    if (expected.length === supplied.length && timingSafeEqual(expected, supplied)) {
      return { ok: true, adminUid: "secret", via: "secret" };
    }
  }

  return {
    ok: false,
    response: apiError(401, "unauthorized", "Authentication required"),
  };
}
