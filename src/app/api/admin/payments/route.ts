import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, isAdmin, adminDb, activatePlan } from "@/lib/firebase-admin";
import { db } from "@/lib/db";
import { payments, adminLogs } from "@/db/schema";
import { eq } from "drizzle-orm";
import { Resend } from "resend";

const PLAN_DISPLAY_NAMES: Record<string, string> = {
  "basic": "Basic",
  "plus": "Plus",
  "pro": "Pro",
};

// Every paid plan grants exactly 1 year of access from the moment it's verified.
const PLAN_DURATION_DAYS = 365;

async function shouldSendPaymentEmails() {
  if (!process.env.RESEND_API_KEY) return false;
  const snap = await adminDb.ref("platform_config/features/email_notifications").get();
  return snap.exists() ? snap.val() === true : false;
}

// POST /api/admin/payments/verify
export async function POST(req: NextRequest) {
  try {
    const adminSecret = req.headers.get("x-admin-secret");
    const isSecretValid = adminSecret === process.env.ADMIN_SECRET;

    // Also allow Firebase admin auth
    let adminUid = "admin_panel";
    if (!isSecretValid) {
      const token = extractToken(req.headers.get("authorization"));
      if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      const decoded = await verifyIdToken(token);
      const adminCheck = await isAdmin(decoded.uid);
      if (!adminCheck) return NextResponse.json({ error: "Admin only" }, { status: 403 });
      adminUid = decoded.uid;
    }

    const { paymentId, action, adminNote } = await req.json();
    if (!paymentId || !action) return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    if (!["verify", "reject"].includes(action)) return NextResponse.json({ error: "Invalid action" }, { status: 400 });

    // Get payment record
    const [payment] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
    if (!payment) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    if (payment.status !== "pending") return NextResponse.json({ error: "Payment already processed" }, { status: 409 });

    if (action === "verify") {
      // Activate plan — 1 year from verification (previously this passed
      // `null`, which activatePlan() treats as a lifetime grant all the way
      // to 2099; every paid plan now genuinely expires after 1 year).
      await activatePlan(payment.uid, payment.planType, PLAN_DURATION_DAYS, String(payment.id));
      const planName = PLAN_DISPLAY_NAMES[payment.planType] || payment.planType;

      // Update payment record
      await db.update(payments).set({
        status: "verified",
        verifiedAt: new Date(),
        verifiedBy: adminUid,
      }).where(eq(payments.id, paymentId));

      // Send email
      try {
        if (await shouldSendPaymentEmails()) {
          const resend = new Resend(process.env.RESEND_API_KEY!);
          await resend.emails.send({
            from: process.env.RESEND_FROM_EMAIL || "noreply@justknown.in",
            to: payment.email,
            subject: `✅ JustKnown — Your ${planName} plan is now active!`,
            html: `
              <div style="font-family: sans-serif; max-width: 500px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #D9730D;">🎓 Plan Activated Successfully!</h2>
                <p>Hi! Your <strong>${planName}</strong> plan on JustKnown is now active.</p>
                <p>Amount paid: <strong>₹${payment.amount}</strong></p>
                <p>Valid for: <strong>1 year from today</strong></p>
                <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard" 
                   style="display: inline-block; background: #D9730D; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin-top: 16px;">
                  Start Preparing →
                </a>
                <p style="color: #666; font-size: 12px; margin-top: 20px;">JustKnown · ECET 2027 Preparation Platform</p>
              </div>
            `,
          });
        }
      } catch (emailErr) {
        console.error("Email failed:", emailErr);
      }
    } else {
      // Reject
      await db.update(payments).set({
        status: "rejected",
        verifiedAt: new Date(),
        verifiedBy: adminUid,
      }).where(eq(payments.id, paymentId));

      // Notify user
      await adminDb.ref(`2027users/${payment.uid}/notifications`).push({
        type: "payment_rejected",
        message: "Your payment was rejected. Contact support with your transaction ID.",
        createdAt: Date.now(),
        read: false,
      });
    }

    // Log admin action
    await db.insert(adminLogs).values({
      adminUid,
      action: `payment_${action}`,
      targetUid: payment.uid,
      metadata: JSON.stringify({ paymentId, planType: payment.planType, amount: payment.amount, adminNote }),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("/api/admin/payments/verify:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// GET /api/admin/payments - list payments for admin
export async function GET(req: NextRequest) {
  try {
    const adminSecret = req.headers.get("x-admin-secret");
    if (adminSecret !== process.env.ADMIN_SECRET) {
      const token = extractToken(req.headers.get("authorization"));
      if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      const decoded = await verifyIdToken(token);
      if (!(await isAdmin(decoded.uid))) return NextResponse.json({ error: "Admin only" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "pending";
    const limit = parseInt(searchParams.get("limit") || "50");

    const rows = await db.select().from(payments)
      .where(eq(payments.status, status))
      .limit(limit)
      .orderBy(payments.submittedAt);

    return NextResponse.json({ payments: rows });
  } catch (err) {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
