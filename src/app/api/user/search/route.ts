// ── /api/user/search ─────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from "next/server";
import { verifyIdToken, extractToken, adminDb, adminAuth } from "@/lib/firebase-admin";

export async function GET(req: NextRequest) {
  try {
    const token = extractToken(req.headers.get("authorization"));
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { uid } = await verifyIdToken(token);

    const q = new URL(req.url).searchParams.get("q") || "";
    if (q.length < 2) return NextResponse.json({ users: [] });

    // Search in Firebase — scan users (works for small user base, add Algolia for scale)
const snap = await adminDb.ref("2027users").get();
    if (!snap.exists()) return NextResponse.json({ users: [] });

    const all = snap.val() as Record<string, any>;
    const qLower = q.toLowerCase();

    const results = Object.entries(all)
      .filter(([eUid, data]) => {
        if (eUid === uid) return false; // Don't show self
        const name = data?.profile?.name?.toLowerCase() || "";
        const email = data?.profile?.email?.toLowerCase() || "";
        return name.includes(qLower) || email.includes(qLower);
      })
      .slice(0, 10)
  // REPLACE WITH:
.map(([eUid, data]) => ({
  uid: eUid,
  name: data?.profile?.name || "Student",
  branch: data?.profile?.branch || "",
  iconId: data?.profile?.iconId ?? 0,
  colorId: data?.profile?.colorId ?? 0,
}));

    return NextResponse.json({ users: results });
  } catch {
    return NextResponse.json({ users: [] });
  }
}
