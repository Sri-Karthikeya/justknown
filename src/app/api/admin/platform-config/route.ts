
import { NextRequest, NextResponse } from "next/server";
import { adminDb, activatePlan } from "@/lib/firebase-admin";

interface PendingReward {
  planType: string;
  durationDays: number;
  reason: string;
  createdAt: number;
}

type PlanMap = { [key: string]: boolean };
type PendingMap = { [uid: string]: PendingReward };

function isAuthorized(req: NextRequest) {
  return req.headers.get("x-admin-secret") === process.env.ADMIN_SECRET;
}

async function processPendingRewards(
  planType: string
): Promise<{ activated: number; total: number; errors: { uid: string; error: string }[] }> {
  const pendingSnap = await adminDb.ref("2027pending_rewards/" + planType).get();
  if (!pendingSnap.exists()) return { activated: 0, total: 0, errors: [] };

  const pending = pendingSnap.val() as PendingMap;
  const uids = Object.keys(pending);
  let activated = 0;
  const errors: { uid: string; error: string }[] = [];

  for (const ownerUid of uids) {
    const reward = pending[ownerUid];
    try {
      await activatePlan(ownerUid, reward.planType, reward.durationDays, reward.reason);

      await adminDb.ref("2027users/" + ownerUid + "/referral").update({
        status: "activated",
        activatedAt: Date.now(),
      });

      await adminDb.ref("2027users/" + ownerUid + "/notifications").push({
        type: "referral_activated",
        message: "Your Plus referral reward is now active!",
        createdAt: Date.now(),
        read: false,
      });

      await adminDb.ref("2027pending_rewards/" + planType + "/" + ownerUid).remove();
      activated++;
    } catch (err: any) {
      console.error("processPendingRewards failed for uid=" + ownerUid, err);
      errors.push({ uid: ownerUid, error: err?.message || String(err) });
    }
  }
  return { activated, total: uids.length, errors };
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const snap = await adminDb.ref("platform_config").get();
  return NextResponse.json({ config: snap.exists() ? snap.val() : {} });
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  await adminDb.ref("platform_config").set(body);

  // Flush pending rewards for every plan that is enabled right now —
  // not just ones that just flipped false→true. This is a safe no-op
  // when there's nothing pending, and it also cleans up any backlog
  // left over from before this reward-flushing logic existed.
  const newPlans: PlanMap = (body && body.plans) ? (body.plans as PlanMap) : {};
  const enabledPlans = Object.keys(newPlans).filter((plan) => newPlans[plan] === true);

  let totalActivated = 0;
  let totalPending = 0;
  const allErrors: { uid: string; error: string }[] = [];
  for (const plan of enabledPlans) {
    const result = await processPendingRewards(plan);
    totalActivated += result.activated;
    totalPending += result.total;
    allErrors.push(...result.errors);
  }

  return NextResponse.json({
    success: true,
    pendingRewardsActivated: totalActivated,
    pendingRewardsFound: totalPending,
    pendingRewardsErrors: allErrors,
  });
}

export async function PATCH(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  await adminDb.ref("platform_config").update(body);

  const newPlans: PlanMap = (body && body.plans) ? (body.plans as PlanMap) : {};
  const enabledPlans = Object.keys(newPlans).filter((plan) => newPlans[plan] === true);

  let totalActivated = 0;
  let totalPending = 0;
  const allErrors: { uid: string; error: string }[] = [];
  for (const plan of enabledPlans) {
    const result = await processPendingRewards(plan);
    totalActivated += result.activated;
    totalPending += result.total;
    allErrors.push(...result.errors);
  }

  return NextResponse.json({
    success: true,
    pendingRewardsActivated: totalActivated,
    pendingRewardsFound: totalPending,
    pendingRewardsErrors: allErrors,
  });
}