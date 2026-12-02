// Server-side only — NEVER import in client components
import { initializeApp, getApps, cert, App } from "firebase-admin/app";
import { getAuth, Auth } from "firebase-admin/auth";
import { getDatabase, Database } from "firebase-admin/database";

let adminApp: App;
let adminAuth: Auth;
let adminDb: Database;

function initAdmin() {
  if (getApps().length > 0) {
    adminApp = getApps()[0];
  } else {
    const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
    adminApp = initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
        clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
        privateKey,
      }),
      databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    });
  }
  adminAuth = getAuth(adminApp);
  adminDb = getDatabase(adminApp);
}

initAdmin();

export { adminAuth, adminDb };

// Verify Firebase ID token from request
export async function verifyIdToken(token: string, checkRevoked = false) {
  return adminAuth.verifyIdToken(token, checkRevoked);
}

// Get token from Authorization header
export function extractToken(authHeader: string | null): string | null {
  if (!authHeader?.startsWith("Bearer ")) return null;
  return authHeader.substring(7);
}

// Check if user is admin (custom claim)
export async function isAdmin(uid: string): Promise<boolean> {
  try {
    const user = await adminAuth.getUser(uid);
    return user.customClaims?.admin === true;
  } catch {
    return false;
  }
}

// Activate plan for user (server-side only)
export async function activatePlan(
  uid: string,
  planType: string,
  durationDays: number | null | undefined,
  paymentId?: string
) {
  const now = Date.now();
  const LIFETIME = new Date("2099-12-31").getTime();
  // Firebase RTDB deletes any field written as `null`, so a lifetime reward
  // saved with durationDays: null comes back as `undefined` on read, not
  // `null`. Use == to catch both, so it doesn't silently produce NaN.
  const expiresAt = (durationDays == null)
    ? LIFETIME
    : now + durationDays * 24 * 60 * 60 * 1000;
  await adminDb.ref(`2027users/${uid}/plan`).set({
    type: planType,
    activatedAt: now,
    expiresAt,
    paymentId: paymentId || null,
  });
}

// Grant admin claim
export async function grantAdminClaim(uid: string) {
  await adminAuth.setCustomUserClaims(uid, { admin: true });
}
