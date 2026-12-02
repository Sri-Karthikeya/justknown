"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { BRANCHES, type Branch } from "@/types";
import toast from "react-hot-toast";

interface Props {
  onComplete: () => void;
}

export default function BranchSelectModal({ onComplete }: Props) {
  const { setBranch, userData } = useAuth();
  const [selected, setSelected] = useState<Branch | null>(null);
  const [loading, setLoading] = useState(false);

  // If branch already set, skip
  if (userData?.profile?.branch) {
    onComplete();
    return null;
  }

  const handleConfirm = async () => {
    if (!selected) return;
    setLoading(true);
    try {
      await setBranch(selected);
      toast.success(`Branch set to ${selected}. Let's go! 🚀`);
      onComplete();
    } catch {
      toast.error("Failed to set branch. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/90 backdrop-blur-sm px-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass rounded-3xl p-8 w-full max-w-lg glow-electric"
      >
        <div className="text-center mb-8">
          <h2 className="font-heading font-extrabold text-3xl text-white mb-3">
            Choose Your Branch
          </h2>
          <p className="text-slate-400">
            This sets your content, tests, and leaderboard.{" "}
            <span className="text-electric">You can change it later in profile.</span>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-8">
          {BRANCHES.map((b) => (
            <button
              key={b.id}
              onClick={() => setSelected(b.id)}
              className={`relative rounded-2xl p-4 border-2 text-left transition-all duration-200 group ${
                selected === b.id
                  ? "border-electric bg-electric/10"
                  : "border-navy-700 bg-navy-800 hover:border-navy-600"
              }`}
            >
              {selected === b.id && (
                <CheckCircle className="absolute top-2 right-2 w-5 h-5 text-electric" />
              )}
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-heading font-bold text-sm mb-3"
                style={{ background: b.color + "33", border: `1px solid ${b.color}44`, color: b.color }}
              >
                {b.id}
              </div>
              <div className="font-heading font-semibold text-white text-sm">{b.id}</div>
              <div className="text-slate-500 text-xs mt-0.5 leading-tight">{b.name}</div>
            </button>
          ))}
        </div>

        <button
          onClick={handleConfirm}
          disabled={!selected || loading}
          className={`w-full py-4 rounded-2xl font-heading font-bold text-lg transition-all duration-200 ${
            selected && !loading
              ? "btn-primary glow-electric"
              : "bg-navy-800 text-slate-500 cursor-not-allowed border border-navy-700"
          }`}
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Setting up...
            </span>
          ) : selected ? (
            `Continue with ${selected} →`
          ) : (
            "Select your branch"
          )}
        </button>

        <p className="text-center text-slate-600 text-xs mt-4">
          MPC (Maths, Physics, Chemistry) tests are shown for all branches
        </p>
      </motion.div>
    </div>
  );
}
