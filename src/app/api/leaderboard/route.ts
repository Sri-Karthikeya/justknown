export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { extractToken, verifyIdToken } from "@/lib/firebase-admin";
import { format } from "date-fns";

function getWeekString() {
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
  return format(monday, "yyyy-MM-dd");
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const tab = searchParams.get("tab") || "daily";
    const branch = searchParams.get("branch") || "all";

    let uid: string | null = null;
    try {
      const token = extractToken(req.headers.get("authorization"));
      if (token) uid = (await verifyIdToken(token)).uid;
    } catch {}

    let path = "";
    if (tab === "daily") path = `leaderboard/daily/${format(new Date(), "yyyy-MM-dd")}`;
    else if (tab === "weekly") path = `leaderboard/weekly/${getWeekString()}`;
    else path = "leaderboard/allTime";

    const snap = await adminDb.ref(path).get();
    if (!snap.exists()) return NextResponse.json({ entries: [], myRank: null });

    const raw = snap.val() as Record<string, any>;
    let entries = Object.entries(raw).map(([eUid, data]) => ({
      uid: eUid,
      name: data.name || "Student",
      score: data.score || data.avgAccuracy || 0,
      accuracy: data.accuracy || data.avgAccuracy || 0,
      branch: data.branch || "CME",
      iconId: data.iconId || 0,
    }));

    // Branch filter
    if (branch !== "all") {
      entries = entries.filter(e => e.branch === branch);
    }

    // Sort by accuracy desc
    entries.sort((a, b) => b.accuracy - a.accuracy);

    // Find my rank
    let myRank = null;
    if (uid) {
      const myIdx = entries.findIndex(e => e.uid === uid);
      if (myIdx !== -1) {
        myRank = { ...entries[myIdx], rank: myIdx + 1 };
      }
    }

    return NextResponse.json({
      entries: entries.slice(0, 50),
      myRank,
    });
  } catch (err) {
    console.error("GET /api/leaderboard:", err);
    return NextResponse.json({ entries: [], myRank: null });
  }
}
