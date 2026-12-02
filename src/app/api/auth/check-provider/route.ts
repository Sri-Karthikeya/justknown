import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase-admin";

// Server-side lookup of an account's linked sign-in providers.
// Used by the login flow to tell "this email has no password set
// (Google-only account)" apart from "wrong password" — a distinction
// the client SDK can't make on its own once email-enumeration
// protection is enabled on the Firebase project.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!email) {
      return NextResponse.json({ error: "Email required" }, { status: 400 });
    }

    try {
      const userRecord = await adminAuth.getUserByEmail(email);
      const providers = userRecord.providerData.map((p) => p.providerId);
      return NextResponse.json({ exists: true, providers });
    } catch (err: any) {
      if (err?.code === "auth/user-not-found") {
        return NextResponse.json({ exists: false, providers: [] });
      }
      throw err;
    }
  } catch (err) {
    console.error("check-provider failed", err);
    // Fail closed/quiet — don't block login flows on this being unavailable.
    return NextResponse.json({ exists: false, providers: [] }, { status: 200 });
  }
}