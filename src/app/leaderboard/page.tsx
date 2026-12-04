"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Trophy, Crown, Medal, Search } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { BRANCHES, ICON_LIST, type Branch, type LeaderboardEntry } from "@/types";
import PlusRouteRedirect from "@/components/PlusRouteRedirect";

type Tab = "daily" | "weekly" | "allTime";

export default function LeaderboardPage() {
  return <PlusRouteRedirect><LeaderboardContent /></PlusRouteRedirect>;
}

function LeaderboardContent() {
  const { user, userData, effectivePlan } = useAuth();
  const [tab, setTab] = useState<Tab>("daily");
  const [branchFilter, setBranchFilter] = useState<Branch | "all">("all");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [myEntry, setMyEntry] = useState<(LeaderboardEntry & { rank: number }) | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ tab, branch: branchFilter });
    fetch(`/api/leaderboard?${params}`)
      .then(r => r.json())
      .then(data => {
        setEntries(data.entries || []);
        setMyEntry(data.myRank || null);
        setLoading(false);
      }).catch(() => setLoading(false));
  }, [tab, branchFilter]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "daily", label: "Today" },
    { id: "weekly", label: "This Week" },
    { id: "allTime", label: "All Time" },
  ];

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="font-heading font-bold text-2xl text-white mb-1 flex items-center gap-2">
          <Trophy className="w-6 h-6 text-yellow-400" /> Leaderboard
        </h1>
        <p className="text-slate-500 text-sm">See where you rank among all ECET 2027 students</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-4 bg-navy-900 rounded-xl p-1 w-fit">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === t.id ? "bg-electric text-white shadow-lg" : "text-slate-400 hover:text-white"
            }`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Branch filter */}
      <div className="flex flex-wrap gap-2 mb-6">
        <button onClick={() => setBranchFilter("all")}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
            branchFilter === "all" ? "bg-electric border-electric text-white" : "border-navy-700 text-slate-400 hover:border-navy-600"
          }`}>All Branches</button>
        {BRANCHES.map(b => (
          <button key={b.id} onClick={() => setBranchFilter(b.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
              branchFilter === b.id ? "border-electric bg-electric/10 text-white" : "border-navy-700 text-slate-400 hover:border-navy-600"
            }`}>{b.id}</button>
        ))}
      </div>

      {/* Top 3 podium */}
      {!loading && entries.length >= 3 && (
        <div className="flex items-end justify-center gap-3 mb-8 px-4">
          {/* 2nd */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
            className="flex flex-col items-center">
            <div className="text-3xl mb-2">{ICON_LIST[entries[1]?.iconId || 0]}</div>
            <div className="text-xs text-slate-400 mb-1 truncate max-w-[80px] text-center">{entries[1]?.name}</div>
            <div className="w-20 h-20 rounded-t-2xl bg-gradient-to-b from-slate-600 to-slate-700 flex flex-col items-center justify-center border border-slate-500">
              <Medal className="w-6 h-6 text-slate-300 mb-0.5" />
              <span className="text-slate-300 font-bold text-lg">2</span>
              <span className="text-slate-400 text-xs">{entries[1]?.score}%</span>
            </div>
          </motion.div>
          {/* 1st */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center">
            <Crown className="w-8 h-8 text-yellow-400 mb-1 animate-pulse-slow" />
            <div className="text-4xl mb-2">{ICON_LIST[entries[0]?.iconId || 0]}</div>
            <div className="text-sm text-white font-semibold mb-1 truncate max-w-[100px] text-center">{entries[0]?.name}</div>
            <div className="w-24 h-28 rounded-t-2xl bg-gradient-to-b from-yellow-600 to-yellow-700 flex flex-col items-center justify-center border border-yellow-500 glow-gold">
              <Trophy className="w-7 h-7 text-yellow-300 mb-0.5" />
              <span className="text-yellow-200 font-bold text-xl">1</span>
              <span className="text-yellow-300 text-xs">{entries[0]?.score}%</span>
            </div>
          </motion.div>
          {/* 3rd */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="flex flex-col items-center">
            <div className="text-3xl mb-2">{ICON_LIST[entries[2]?.iconId || 0]}</div>
            <div className="text-xs text-slate-400 mb-1 truncate max-w-[80px] text-center">{entries[2]?.name}</div>
            <div className="w-20 h-16 rounded-t-2xl bg-gradient-to-b from-orange-700 to-orange-800 flex flex-col items-center justify-center border border-orange-600">
              <Medal className="w-5 h-5 text-orange-300 mb-0.5" />
              <span className="text-orange-200 font-bold text-lg">3</span>
              <span className="text-orange-300 text-xs">{entries[2]?.score}%</span>
            </div>
          </motion.div>
        </div>
      )}

      {/* Table */}
      <div className="glass rounded-2xl overflow-hidden">
        <div className="grid grid-cols-[auto_1fr_auto_auto] gap-0">
          {/* Header */}
          <div className="col-span-4 grid grid-cols-[auto_1fr_auto_auto] px-4 py-3 border-b border-navy-700 text-xs text-slate-500 font-semibold">
            <div className="w-10">#</div>
            <div>Student</div>
            <div className="w-20 text-right">Score</div>
            <div className="w-16 text-right">Branch</div>
          </div>

          {loading ? (
            <div className="col-span-4 py-10 text-center text-slate-500">
              <div className="w-6 h-6 border-2 border-electric/30 border-t-electric rounded-full animate-spin mx-auto mb-2" />
              Loading...
            </div>
          ) : entries.length === 0 ? (
            <div className="col-span-4 py-10 text-center text-slate-500">No data yet</div>
          ) : (
            entries.slice(0, 50).map((entry, i) => {
              const isMe = entry.uid === user?.uid;
              const rank = i + 1;
              const rankEl = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : rank;
              return (
                <motion.div key={entry.uid} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.02 }}
                  className={`col-span-4 grid grid-cols-[auto_1fr_auto_auto] px-4 py-3 border-b border-navy-800/50 items-center ${
                    isMe ? "bg-electric/5 border-l-2 border-l-electric" : "hover:bg-navy-800/30"
                  }`}>
                  <div className={`w-10 text-sm font-bold ${rank <= 3 ? "text-lg" : "text-slate-400"}`}>{rankEl}</div>
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{ICON_LIST[entry.iconId || 0]}</span>
                    <div>
                      <p className={`text-sm font-medium ${isMe ? "text-electric" : "text-white"}`}>
                        {entry.name} {isMe && <span className="text-xs text-electric/70">(you)</span>}
                      </p>
                    </div>
                  </div>
                  <div className="w-20 text-right">
                    <span className={`text-sm font-bold ${rank === 1 ? "text-yellow-400" : rank <= 3 ? "text-orange-400" : "text-white"}`}>
                      {entry.accuracy}%
                    </span>
                  </div>
                  <div className="w-16 text-right">
                    <span className="text-xs text-slate-500 bg-navy-700/50 px-2 py-0.5 rounded">{entry.branch}</span>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>

        {/* My rank if not in top 50 */}
        {myEntry && myEntry.rank > 50 && (
          <div className="border-t border-navy-700 bg-electric/5 px-4 py-3 grid grid-cols-[auto_1fr_auto_auto] items-center">
            <div className="w-10 text-slate-400 font-bold text-sm">#{myEntry.rank}</div>
            <div className="flex items-center gap-3">
              <span className="text-xl">{ICON_LIST[myEntry.iconId || 0]}</span>
              <p className="text-electric text-sm font-medium">{myEntry.name} <span className="text-electric/70 text-xs">(you)</span></p>
            </div>
            <div className="w-20 text-right text-white font-bold text-sm">{myEntry.accuracy}%</div>
            <div className="w-16 text-right">
              <span className="text-xs text-slate-500 bg-navy-700/50 px-2 py-0.5 rounded">{myEntry.branch}</span>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
