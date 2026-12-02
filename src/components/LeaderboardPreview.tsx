"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ChevronRight, Crown, Lock, Trophy } from "lucide-react";
import Link from "next/link";
import { ICON_LIST } from "@/types";

type Entry = {
  uid: string;
  name: string;
  accuracy: number;
  branch: string;
  iconId: number;
};

const RANK_LABELS = ["1st", "2nd", "3rd"];

export default function LeaderboardPreview() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/leaderboard?tab=daily&branch=all", {
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : { entries: [] }))
      .then((data) => {
        setEntries((data.entries || []).slice(0, 10));
        setLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  return (
    <section className="py-16 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="font-heading font-bold text-xl text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-yellow-400" />
              Today's Top Students
            </h2>
            <p className="text-slate-500 text-xs mt-1">
              Updated live. Login to track your own rank
            </p>
          </div>
          <Link
            href="/register"
            className="text-xs text-electric flex items-center gap-1 hover:gap-2 transition-all font-semibold"
          >
            Join & compete <ChevronRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="glass rounded-2xl overflow-hidden relative">
          {!loading && entries.length > 0 && (
            <div className="grid grid-cols-3 gap-px bg-navy-700/30 border-b border-navy-700">
              {entries.slice(0, 3).map((entry, index) => (
                <div
                  key={entry.uid}
                  className={`flex flex-col items-center py-4 px-2 ${
                    index === 0 ? "bg-yellow-500/5" : "bg-navy-800/40"
                  }`}
                >
                  {index === 0 && (
                    <Crown className="w-4 h-4 text-yellow-400 mb-1 animate-pulse" />
                  )}
                  <span className="text-2xl mb-1">{ICON_LIST[entry.iconId || 0]}</span>
                  <span
                    className={`text-xs font-bold truncate max-w-[72px] text-center ${
                      index === 0 ? "text-yellow-300" : "text-slate-300"
                    }`}
                  >
                    {entry.name}
                  </span>
                  <span
                    className={`text-[10px] mt-0.5 font-semibold ${
                      index === 0
                        ? "text-yellow-400"
                        : index === 1
                          ? "text-slate-300"
                          : "text-orange-400"
                    }`}
                  >
                    {RANK_LABELS[index]} - {entry.accuracy}%
                  </span>
                  <span className="text-[9px] text-slate-600 mt-0.5 bg-navy-700/60 px-1.5 py-0.5 rounded">
                    {entry.branch}
                  </span>
                </div>
              ))}
            </div>
          )}

          {loading ? (
            <div className="flex flex-col gap-0">
              {Array.from({ length: 7 }).map((_, index) => (
                <div key={index} className="h-12 shimmer border-b border-navy-800/40" />
              ))}
            </div>
          ) : (
            <div className="relative">
              {entries.slice(3).map((entry, index) => {
                const rank = index + 4;
                const isBlurred = index >= 5;

                return (
                  <motion.div
                    key={entry.uid}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.04 }}
                    className={`grid grid-cols-[32px_1fr_auto_auto] items-center gap-3 px-4 py-3 border-b border-navy-800/40 last:border-0 transition-colors ${
                      isBlurred
                        ? "blur-[3px] select-none pointer-events-none"
                        : "hover:bg-navy-800/30"
                    }`}
                  >
                    <span className="text-slate-500 text-xs font-bold text-center">
                      #{rank}
                    </span>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-lg">{ICON_LIST[entry.iconId || 0]}</span>
                      <span className="text-sm text-white font-medium truncate">
                        {entry.name}
                      </span>
                    </div>
                    <span className="text-sm font-bold text-white">{entry.accuracy}%</span>
                    <span className="text-[10px] text-slate-500 bg-navy-700/50 px-2 py-0.5 rounded">
                      {entry.branch}
                    </span>
                  </motion.div>
                );
              })}

              {entries.length > 0 && (
                <div className="absolute bottom-0 left-0 right-0 h-28 flex flex-col items-center justify-end pb-5 bg-gradient-to-t from-navy-900/95 via-navy-900/70 to-transparent">
                  <div className="flex items-center gap-2 mb-2">
                    <Lock className="w-3.5 h-3.5 text-electric" />
                    <span className="text-sm text-slate-300 font-semibold">
                      See all 50+ students & your rank
                    </span>
                  </div>
                  <Link
                    href="/register"
                    className="btn-primary px-6 py-2 text-sm inline-flex items-center gap-2"
                  >
                    Login / Register Free <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
