import { NextRequest } from "next/server";
import { z } from "zod";
import { adminDb } from "@/lib/firebase-admin";
import { apiError, apiOk } from "@/lib/api-errors";
import { requireUser } from "@/lib/require-user";
import { parseJson } from "@/lib/validate";

const STARTER_PLAN_DURATION_MS = 365 * 24 * 60 * 60 * 1000;

function buildStarterPlan(now = Date.now()) {
  return {
    type: "basic",
    activatedAt: now,
    expiresAt: now + STARTER_PLAN_DURATION_MS,
  };
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireUser(req);
    if (!auth.ok) return auth.response;
    const parsed = await parseJson(
      req,
      z.object({ name: z.string().max(200).optional() }).strict()
    );
    if (!parsed.ok) return parsed.response;

    const { decoded, uid } = auth;
    const now = Date.now();
    const userRef = adminDb.ref(`2027users/${uid}`);
    const existingSnap = await userRef.child("profile").get();
    const cleanName = (value: unknown) =>
      typeof value === "string"
        ? value.replace(/[\u0000-\u001F\u007F-\u009F]/g, "").trim().slice(0, 60)
        : "";
    const safeName = cleanName(parsed.data.name) || cleanName(decoded.name) || "Student";
    const verifiedEmail = decoded.email || "";

    if (!existingSnap.exists()) {
      await userRef.set({
        profile: {
          uid,
          name: safeName,
          email: verifiedEmail,
          branch: null,
          iconId: 0,
          colorId: 0,
          createdAt: now,
          lastLogin: now,
          appSource: "knowren",
        },
        plan: buildStarterPlan(now),
        streak: { current: 0, best: 0, lastCompletedDate: null, history: {} },
        referral: null,
        presence: { isOnline: false, lastSeenAt: now },
      });

      return apiOk({ created: true });
    }

    await userRef.child("plan").transaction((currentPlan) => {
      if (currentPlan == null || currentPlan.type === "free") {
        return buildStarterPlan(now);
      }
      return;
    });

    await userRef.child("profile").update({ lastLogin: now });
    return apiOk({ created: false });
  } catch (err) {
    console.error("Create auth profile failed", err);
    return apiError(500, "server_error", "Could not create user profile");
  }
}
