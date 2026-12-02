
import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb, activatePlan } from "@/lib/firebase-admin";

export async function POST(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const { code } = await req.json();
    if (!code || code.trim().length < 4) {
      return NextResponse.json({ error: "Invalid code" }, { status: 400 });
    }

    const codeUpper = code.trim().toUpperCase();

    // Look up referral code
    const codeSnap = await adminDb.ref(`2027referral_codes/${codeUpper}`).get();
    if (!codeSnap.exists()) {
      return NextResponse.json({ error: "Referral code not found" }, { status: 404 });
    }

    const codeData = codeSnap.val();

    // Can't use own code
    if (codeData.ownerUid === uid) {
      return NextResponse.json({ error: "You cannot use your own referral code" }, { status: 400 });
    }

    // Already activated
    if (codeData.status === "activated") {
      return NextResponse.json({ error: "This referral code has already been used" }, { status: 409 });
    }

    // Check if Plus plan is currently enabled in platform_config
    const planSnap = await adminDb.ref("platform_config/plans/plus").get();
    // Default: enabled if the key doesn't exist yet
    const isPlanEnabled = !planSnap.exists() || planSnap.val() !== false;

    if (isPlanEnabled) {
      // Plan is active, so activate Plus immediately for owner — 1 year, same as a paid purchase.
      await activatePlan(codeData.ownerUid, "plus", 365, `referral:${codeUpper}`);
    } else {
      // Plan is disabled — save pending reward, fires when admin re-enables the plan
      await adminDb.ref(`2027pending_rewards/plus/${codeData.ownerUid}`).set({
        planType: "plus",
        durationDays: 365,
        reason: `referral:${codeUpper}`,
        createdAt: Date.now(),
      });
    }

    // Mark code as activated regardless (code is consumed, can't be reused)
    await adminDb.ref(`2027referral_codes/${codeUpper}`).update({
      status: "activated",
      usedByUid: uid,
      activatedAt: Date.now(),
    });

    // Update owner referral status
    await adminDb.ref(`2027users/${codeData.ownerUid}/referral`).update({
      status: isPlanEnabled ? "activated" : "pending",
      activatedAt: isPlanEnabled ? Date.now() : null,
      usedBy: [uid],
    });

    // Save which code the new user used
    await adminDb.ref(`2027users/${uid}/profile`).update({
      usedReferralCode: codeUpper,
    });

    // Notify owner
    const notifMessage = isPlanEnabled
      ? "🎉 Your referral code was used! Plus plan is now unlocked for free!"
      : "🎉 Your referral code was used! Plus plan reward is pending — it will activate once the plan is available.";

    await adminDb.ref(`2027users/${codeData.ownerUid}/notifications`).push({
      type: "referral_activated",
      message: notifMessage,
      createdAt: Date.now(),
      read: false,
    });

    return NextResponse.json({
      success: true,
      message: isPlanEnabled
        ? "Referral applied! Your friend gets Plus."
        : "Referral applied! Reward is pending and will activate when the plan becomes available.",
      status: isPlanEnabled ? "activated" : "pending",
    });
  } catch (err) {
    console.error("POST /api/referral/apply:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}