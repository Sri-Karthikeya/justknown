import { NextRequest, NextResponse } from "next/server";
import { adminDb, extractToken, verifyIdToken } from "@/lib/firebase-admin";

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
    const token = extractToken(req.headers.get("authorization"));
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const decoded = await verifyIdToken(token);
    const body = await req.json().catch(() => ({}));
    const now = Date.now();
    const userRef = adminDb.ref(`2027users/${decoded.uid}`);
    const existingSnap = await userRef.child("profile").get();

    if (!existingSnap.exists()) {
      await userRef.set({
        profile: {
          uid: decoded.uid,
          name: body.name || decoded.name || "Student",
          email: body.email || decoded.email || "",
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

      return NextResponse.json({ created: true });
    }

    const planSnap = await userRef.child("plan").get();
    if (planSnap.val()?.type === "free") {
      await userRef.child("plan").set(buildStarterPlan(now));
    }

    await userRef.child("profile").update({ lastLogin: now });
    return NextResponse.json({ created: false });
  } catch (err) {
    console.error("Create auth profile failed", err);
    return NextResponse.json(
      { error: "Could not create user profile" },
      { status: 500 }
    );
  }
}