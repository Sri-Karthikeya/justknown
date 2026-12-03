import "server-only";
import { adminDb } from "@/lib/firebase-admin";
import type { payments } from "@/db/schema";

type PaymentRow = typeof payments.$inferSelect;
const grantRef = (uid: string, paymentId: number) => adminDb.ref(`2027users/${uid}/grants/${paymentId}`);

export async function createPaymentGrant({ uid, paymentId, startsAt }: { uid: string; paymentId: number; startsAt: number }): Promise<void> {
  const ref = grantRef(uid, paymentId);
  const result = await ref.transaction((current) => {
    if (current?.revokedAt != null) return;
    return { plan: "plus", source: "payment", paymentId, startedAt: startsAt, lifetime: true };
  });
  if (!result.committed) throw new Error("payment grant is revoked");
}

export async function revokePaymentGrant(uid: string, paymentId: number, atMs: number, originalStartsAt = atMs): Promise<void> {
  const ref = grantRef(uid, paymentId);
  await ref.transaction((current) => ({
    ...(current && typeof current === "object" ? current : { plan: "plus", source: "payment", paymentId, startedAt: originalStartsAt, lifetime: true }),
    revokedAt: atMs,
  }));
}

export async function restorePaymentGrant(uid: string, paymentId: number): Promise<void> {
  await grantRef(uid, paymentId).child("revokedAt").remove();
}

export async function ensurePaymentGrant(payment: PaymentRow): Promise<void> {
  if (!["under_review", "urgent_review", "approved"].includes(payment.status ?? "") || !payment.grantStartsAt) return;
  const ref = grantRef(payment.uid, payment.id);
  const snapshot = await ref.get();
  if (!snapshot.exists()) await createPaymentGrant({ uid: payment.uid, paymentId: payment.id, startsAt: payment.grantStartsAt.getTime() });
}

export async function hasActivePaymentGrant(uid: string): Promise<boolean> {
  const snapshot = await adminDb.ref(`2027users/${uid}/grants`).get();
  if (!snapshot.exists()) return false;
  return Object.values(snapshot.val() as Record<string, { plan?: string; source?: string; revokedAt?: number | null }>)
    .some((grant) => grant?.plan === "plus" && grant.revokedAt == null);
}
