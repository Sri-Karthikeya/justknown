import { NextRequest } from "next/server";
import { apiError } from "@/lib/api-errors";
import { extractToken, verifyIdToken } from "@/lib/firebase-admin";

export async function requireUser(
  req: NextRequest,
  opts: { fresh?: boolean } = {}
) {
  const token = extractToken(req.headers.get("authorization"));
  if (!token) {
    return {
      ok: false as const,
      response: apiError(401, "unauthorized", "Authentication required"),
    };
  }

  try {
    const decoded = await verifyIdToken(token, opts.fresh === true);
    return { ok: true as const, uid: decoded.uid, decoded };
  } catch {
    return {
      ok: false as const,
      response: apiError(401, "unauthorized", "Authentication required"),
    };
  }
}
