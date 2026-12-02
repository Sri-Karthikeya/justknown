"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles } from "lucide-react";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/hooks/useAuth";

export default function TrialExpiryMonitor() {
  const { user, userData } = useAuth();
  const [showEnded, setShowEnded] = useState(false);
  const expiresAt = userData?.trial?.expiresAt;

  useEffect(() => {
    if (!user || !expiresAt || expiresAt <= Date.now()) return;
    let cancelled = false;
    let retryTimer: number | undefined;

    const refreshEntitlement = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;
      try {
        const response = await fetch("/api/me/entitlement", {
          headers: { Authorization: `Bearer ${await currentUser.getIdToken()}` },
          cache: "no-store",
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result) throw new Error("Could not refresh entitlement");
        if (!cancelled && !result.trial?.active && (result.effectivePlan === "basic" || result.effectivePlan === "free")) {
          setShowEnded(true);
        }
      } catch {
        if (!cancelled) retryTimer = window.setTimeout(refreshEntitlement, 5000);
      }
    };

    const timer = window.setTimeout(refreshEntitlement, Math.max(0, expiresAt - Date.now()));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [expiresAt, user?.uid]);

  return (
    <AnimatePresence>
      {showEnded && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[300] bg-navy-950/90 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div initial={{ y: 12, scale: 0.98 }} animate={{ y: 0, scale: 1 }} className="glass rounded-2xl p-7 max-w-sm w-full text-center border border-electric/20">
            <Sparkles className="w-8 h-8 text-electric mx-auto mb-3" />
            <h2 className="font-heading font-bold text-xl text-white mb-2">Your Plus trial ended</h2>
            <p className="text-slate-400 text-sm mb-5">Your account is back on Basic. Your study progress is still here.</p>
            <div className="flex gap-3 justify-center">
              <button onClick={() => setShowEnded(false)} className="btn-ghost px-4 py-2">Continue on Basic</button>
              <Link href="/pricing" onClick={() => setShowEnded(false)} className="btn-primary px-4 py-2">Get Plus</Link>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
