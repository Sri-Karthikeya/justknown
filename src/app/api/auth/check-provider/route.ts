import { NextRequest } from "next/server";
import { z } from "zod";
import { adminAuth } from "@/lib/firebase-admin";
import { apiError, apiOk } from "@/lib/api-errors";
import { getClientIp, hmacHex, rateLimit } from "@/lib/rate-limit";
import { parseJson } from "@/lib/validate";

// Server-side lookup of an account's linked sign-in providers.
// Used by the login flow to tell "this email has no password set
// (Google-only account)" apart from "wrong password" — a distinction
// the client SDK can't make on its own once email-enumeration
// protection is enabled on the Firebase project.
export async function POST(req: NextRequest) {
  try {
    const ipHash = hmacHex(getClientIp(req));
    const limit = await rateLimit({
      key: `cp:${ipHash}`,
      limit: 10,
      windowSec: 60,
      failClosed: false,
    });
    if (!limit.ok) {
      return apiError(429, "rate_limited", "Too many attempts. Try again shortly.", {
        "Retry-After": String(limit.retryAfterSec),
      });
    }

    const parsed = await parseJson(
      req,
      z.object({ email: z.string().trim().max(254).email() }).strict()
    );
    if (!parsed.ok) return parsed.response;
    const email = parsed.data.email.toLowerCase();

    try {
      const userRecord = await adminAuth.getUserByEmail(email);
      const providers = userRecord.providerData.map((p) => p.providerId);
      return apiOk({ exists: true, providers });
    } catch (err: any) {
      if (err?.code === "auth/user-not-found") {
        return apiOk({ exists: false, providers: [] });
      }
      throw err;
    }
  } catch (err) {
    console.error("check-provider failed", err);
    // Fail closed/quiet — don't block login flows on this being unavailable.
    return apiOk({ exists: false, providers: [] }, 200);
  }
}
