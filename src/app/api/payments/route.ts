import { NextRequest, NextResponse } from "next/server";
// import { verifyIdToken, extractToken } from "@/lib/firebase-admin";
import { verifyIdToken, extractToken, adminDb } from "@/lib/firebase-admin";
import { PLAN_PRICES as FALLBACK_PRICES } from "@/types";
import { db } from "@/lib/db";
import { payments } from "@/db/schema";
import { eq, and } from "drizzle-orm";

// const PLAN_PRICES: Record<string, number> = {
//   "10m_plus": 99, "10m_pro": 179,
//   "6m_basic": 149, "6m_pro": 249,
//   "3m_basic": 129, "3m_pro": 199,
//   "1m_basic": 79, "1m_pro": 129,
// };

const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME!;
const CLOUDINARY_UPLOAD_PRESET = process.env.CLOUDINARY_UPLOAD_PRESET!;
const CLOUDINARY_BASE_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}`;
const ACTIVE_PAID_PLANS = new Set(["plus", "pro"]);


export async function POST(req: NextRequest) {
  try {
    // ← ADD THESE 3 LINES (prices now live in Firebase, admin can change anytime)
    const priceSnap = await adminDb.ref("platform_config/pricing").get();
    const PLAN_PRICES: Record<string, number> = priceSnap.exists()
      ? priceSnap.val()
      : (FALLBACK_PRICES as Record<string, number>);

    const token = extractToken(req.headers.get("authorization"));
    // ... rest of handler unchanged
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const decoded = await verifyIdToken(token);
    const uid = decoded.uid;

    const formData = await req.formData();
    const planType = formData.get("planType") as string;
    const amount = parseInt(formData.get("amount") as string);
    const upiTxnId = (formData.get("upiTxnId") as string)?.trim().toUpperCase();
    const email = formData.get("email") as string;
    const screenshotFile = formData.get("screenshot") as File | null;

    // Validate plan
    if (!ACTIVE_PAID_PLANS.has(planType) || !PLAN_PRICES[planType]) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    const planOn = await adminDb.ref(`platform_config/plans/${planType}`).get();
    if (planOn.exists() && planOn.val() === false) {
      return NextResponse.json({ error: "This plan is not available yet" }, { status: 403 });
    }

    // Validate amount (allow ±1 for rounding)
    const expectedAmount = PLAN_PRICES[planType];
    if (Math.abs(amount - expectedAmount) > 5) {
      return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
    }

    // Validate txnId
    if (!upiTxnId || upiTxnId.length < 6) {
      return NextResponse.json({ error: "Invalid transaction ID" }, { status: 400 });
    }

    // Check duplicate txnId
    const existing = await db
      .select({ id: payments.id })
      .from(payments)
      .where(eq(payments.upiTxnId, upiTxnId))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json({ error: "Transaction ID already submitted. Contact support if this is an error." }, { status: 409 });
    }

    // Check if user has pending payment
    const pendingCheck = await db
      .select({ id: payments.id })
      .from(payments)
      .where(and(eq(payments.uid, uid), eq(payments.status, "pending")))
      .limit(1);

    if (pendingCheck.length > 0) {
      return NextResponse.json({ error: "You already have a pending payment. Wait for it to be verified." }, { status: 409 });
    }

    // Upload screenshot to Cloudinary (if provided)
    let screenshotUrl: string | null = null;
    if (screenshotFile) {
      try {
        screenshotUrl = await uploadToCloudinary(screenshotFile);
      } catch (err) {
        console.error("Cloudinary upload failed:", err);
        // Non-fatal — continue without screenshot
      }
    }

    // Insert payment record
    const [inserted] = await db.insert(payments).values({
      uid,
      email: email || decoded.email || "",
      planType,
      amount,
      upiTxnId,
      screenshotUrl,
      status: "pending",
    }).returning({ id: payments.id });

    return NextResponse.json({ success: true, paymentId: inserted.id });
  } catch (err: any) {
    console.error("POST /api/payments:", err);
    if (err.code === "23505") {
      return NextResponse.json({ error: "Transaction ID already exists." }, { status: 409 });
    }
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

async function uploadToCloudinary(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

  const res = await fetch(`${CLOUDINARY_BASE_URL}/image/upload`, {
    method: "POST",
    body: form,
  });

  const data = await res.json();
  if (!res.ok || !data.secure_url) {
    throw new Error(data.error?.message || "Cloudinary upload failed");
  }

  return data.secure_url;
}
