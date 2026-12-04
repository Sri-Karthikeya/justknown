"use client";
import { type ReactNode, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Copy, Clock } from "lucide-react";
import { useRouter } from "next/navigation";
import BrandLogo from "@/components/BrandLogo";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { type PlanType, type PlatformConfig, PLAN_LABELS } from "@/types";
import { getPlatformConfig } from "@/lib/platform-config";
import toast from "react-hot-toast";
import { loadTrialEligibility, startTrialFlow, withAuthIntent, type ClientEntitlement, type TrialEligibility } from "@/lib/trial-client";
import PaymentModal from "@/components/PaymentModal";

const ALL_PLANS = [
  {
    id: "basic" as PlanType, name: "Basic", price: 0, duration: "1 Year",
    color: "from-slate-700 to-slate-600", popular: false, war: false,
    tagline: "For regular prep: tests, the daily test and your streak.",
  },
  {
    id: "plus" as PlanType, name: "Plus", price: 149, duration: "One-time payment. Lifetime access.",
    color: "from-blue-700 to-blue-600", popular: true, war: false,
    tagline: "For daily study: guided learning paths, full tests and solutions.",
  },
  {
    id: "pro" as PlanType, name: "Pro", price: 249, duration: "1 Year",
    color: "from-violet-700 to-blue-700", popular: false, war: true,
    tagline: "Everything in Plus, with advanced tools for top rankers.",
  },
];

// ── Price from DB, fallback to hardcoded ──────────────────────────────────
function planPrice(config: PlatformConfig | null, plan: (typeof ALL_PLANS)[0]): number {
  if (plan.price === 0) return 0;
  const fromDb = (config?.pricing as Record<string, number> | undefined)?.[plan.id];
  return typeof fromDb === "number" ? fromDb : plan.price;
}

// ── Public shell (no sidebar) ─────────────────────────────────────────────
function PublicPricingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-navy-950 bg-grid">
      <div className="max-w-7xl mx-auto px-4 lg:px-6 xl:px-8 py-6 md:py-8">
        {children}
      </div>
    </div>
  );
}

// ── Plan card (separate component so useState works per card) ─────────────
interface PlanCardProps {
  plan: (typeof ALL_PLANS)[0];
  i: number;
  config: PlatformConfig | null;
  effectivePlan: string;
  storedPlanType: string | undefined;
  user: any;
  loading: boolean;
  upiConfigured: boolean;
  trialEligibility: TrialEligibility | null;
  trialActive: boolean;
  trialExpiresAt: number | null;
  now: number;
  router: ReturnType<typeof useRouter>;
  onSelect: (plan: (typeof ALL_PLANS)[0]) => void;
  onStartTrial: () => void;
}

function PlanCard({
  plan, i, config, effectivePlan, storedPlanType,
  user, loading, upiConfigured, trialEligibility, trialActive, trialExpiresAt, now, router, onSelect, onStartTrial,
}: PlanCardProps) {
  const isCurrent         = effectivePlan === plan.id;
  const isPending         = storedPlanType === plan.id && storedPlanType !== effectivePlan;
  const isDisabled        = !!(config && config.plans[plan.id] === false);
  const isFree            = plan.id === "basic";
  const effectivelyDisabled = isDisabled && !isFree;
  const price             = planPrice(config, plan);
  const trialAvailable = plan.id === "plus" && config?.trial?.enabled === true && !effectivelyDisabled;
  const showTrialCta = trialAvailable && (!user || trialEligibility === "eligible" || trialEligibility === "needs_email_verification");
  const trialRemaining = trialExpiresAt ? Math.max(0, trialExpiresAt - now) : 0;
  const trialRemainingLabel = trialRemaining >= 24 * 60 * 60 * 1000
    ? `${Math.floor(trialRemaining / (24 * 60 * 60 * 1000))}d ${Math.floor((trialRemaining % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000))}h left`
    : `${Math.floor(trialRemaining / (60 * 60 * 1000))}h ${Math.floor((trialRemaining % (60 * 60 * 1000)) / (60 * 1000))}m left`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.04 }}
      className={`glass rounded-2xl p-3 sm:p-5 flex flex-col relative overflow-visible transition-opacity ${
        effectivelyDisabled ? "opacity-60" : ""
      } ${plan.war     ? "border-red-700/40"    : ""}
        ${plan.popular  ? "border-electric/40"   : ""}
        ${isCurrent     ? "ring-2 ring-electric" : ""}
        ${isPending     ? "ring-2 ring-amber-500/60" : ""}`}
    >
      {/* ── Badges ── */}
      {isCurrent && (
        <span className="absolute -top-3 right-2 bg-green-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full z-10 whitespace-nowrap">
          ✓ Active
        </span>
      )}
      {isPending && !isCurrent && (
        <span className="absolute -top-3 right-2 bg-amber-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full z-10 whitespace-nowrap">
          ⏳ Pending
        </span>
      )}
      {effectivelyDisabled && !isCurrent && !isPending && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-slate-700 text-slate-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap z-10">
          Coming Soon
        </span>
      )}
      {plan.popular && !isCurrent && !isPending && !effectivelyDisabled && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-electric text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap z-10">
          POPULAR
        </span>
      )}
      {plan.war && !isCurrent && !isPending && !effectivelyDisabled && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-red-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap z-10">
          ⚔️ WAR
        </span>
      )}

      {/* ── Plan name pill ── */}
      <div className={`inline-flex bg-gradient-to-r ${plan.color} rounded-lg px-2 py-0.5 text-[10px] sm:text-xs font-bold text-white mb-2 w-fit`}>
        {plan.name}
      </div>

      {/* ── Price ── */}
      <div className="font-heading font-extrabold text-xl sm:text-3xl mb-0.5">
        {plan.price === 0
          ? <span className="text-white">Free</span>
          : effectivelyDisabled
          ? <span className="text-slate-400 text-base sm:text-lg">Coming soon</span>
          : <span className="text-white">₹{price}</span>
        }
      </div>
      <div className="text-slate-500 text-[10px] sm:text-sm mb-3">{plan.duration}</div>

      {/* ── Features — hidden on mobile, tap to reveal ── */}
      <p className="text-xs text-slate-400 mb-3 flex-1">{plan.tagline}</p>

      {/* ── CTA ── */}
      <button
        onClick={() => {
          if (showTrialCta) {
            if (!user) router.push(withAuthIntent("/register", "plus_trial", "/dashboard"));
            else if (trialEligibility === "needs_email_verification") router.push(withAuthIntent("/verify-email", "plus_trial", "/dashboard"));
            else onStartTrial();
            return;
          }
          if (trialActive && plan.id === "plus") return;
          if (isCurrent || isPending || loading || effectivelyDisabled || plan.id !== "plus") return;
          if (!user) { router.push("/login?intent=plus_pay&next=/pricing"); return; }
          if (!user.emailVerified) { router.push("/verify-email?intent=plus_pay&next=/pricing"); return; }
          onSelect(plan);
        }}
        disabled={isCurrent || isPending || loading || effectivelyDisabled}
        className={`w-full py-2 sm:py-2.5 rounded-xl text-[11px] sm:text-sm font-bold transition-all active:scale-95 ${
          isCurrent
            ? "bg-green-900/30 text-green-400 border border-green-700/30 cursor-default"
            : isPending
            ? "bg-amber-900/30 text-amber-400 border border-amber-700/30 cursor-default"
            : effectivelyDisabled
            ? "bg-navy-800 text-slate-600 border border-navy-700 cursor-not-allowed"
            : plan.war     ? "btn-war"
            : plan.popular ? "btn-primary"
            : "btn-ghost"
        }`}
      >
        {trialActive && plan.id === "plus" ? `Trial active: ${trialRemainingLabel}`
          : isCurrent          ? "✓ Current Plan"
          : isPending       ? "⏳ Pending"
          : effectivelyDisabled ? "Coming Soon"
          : showTrialCta && trialEligibility === "needs_email_verification" ? "Verify email to start trial"
          : showTrialCta ? "Start 2-day free trial"
          : upiConfigured   ? `Get ${plan.name} →`
          : "Enquire →"}
      </button>

      {trialActive && plan.id === "plus" && (
        <button onClick={() => onSelect(plan)} disabled={loading} className="btn-ghost w-full mt-2 py-2 text-xs">
          Get Plus
        </button>
      )}

      {!user && !showTrialCta && !isCurrent && !effectivelyDisabled && (
        <p className="mt-1.5 text-center text-[10px] text-slate-600">Login required</p>
      )}
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────
export default function PricingPage() {
  const { user, userData, effectivePlan, storedPlanType, loading } = useAuth();
  const router = useRouter();
  const [config, setConfig]             = useState<PlatformConfig | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<(typeof ALL_PLANS)[0] | null>(null);
  const [showModal, setShowModal]       = useState(false);
  const [trialEntitlement, setTrialEntitlement] = useState<ClientEntitlement | null>(null);
  const [now, setNow] = useState(Date.now());
  const [upiConfigured, setUpiConfigured] = useState(false);

  useEffect(() => {
    getPlatformConfig().then(setConfig);
    fetch("/api/payments/availability", { cache: "no-store" }).then((response) => response.json()).then((data) => setUpiConfigured(data.available === true)).catch(() => setUpiConfigured(false));
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) { setTrialEntitlement(null); return; }
    user.getIdToken().then(loadTrialEligibility).then((value) => {
      if (active) setTrialEntitlement(value);
    }).catch(() => {});
    return () => { active = false; };
  }, [user?.uid]);

  useEffect(() => {
    if (!trialEntitlement?.trial.active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [trialEntitlement?.trial.active]);

  const handleStartTrial = async () => {
    if (!user) {
      router.push(withAuthIntent("/register", "plus_trial", "/dashboard"));
      return;
    }
    try {
      const token = await user.getIdToken();
      let result = await startTrialFlow(token);
      if (result.outcome === "needs_verification") {
        router.push(withAuthIntent("/verify-email", "plus_trial", "/dashboard"));
        return;
      }
      if (result.outcome === "confirm") {
        if (!window.confirm(`Start your ${result.entitlement.trialHours}-hour Plus trial? No payment is needed.`)) return;
        result = await startTrialFlow(token, { autoStart: true });
      }
      if (result.outcome === "started") toast.success("Your Plus trial has started.");
      else if (result.outcome === "active") toast.success("Your Plus trial is active.");
      else if (result.outcome === "used") toast("You have already used your free trial.");
      else if (result.outcome === "already_plus") toast("Your account already has Plus access.");
      else if (result.outcome === "error") toast.error(result.message);
      setTrialEntitlement(await loadTrialEligibility(token));
    } catch {
      toast.error("Unable to start your trial right now.");
    }
  };

  const Shell         = user ? DashboardLayout : PublicPricingLayout;
  const hasPendingPlan = storedPlanType && storedPlanType !== effectivePlan;

  return (
    <Shell>
      {/* ── Header ── */}
      <div className="mb-6 text-center">
        <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-white mb-2">
          Choose Your Plan
        </h1>
        <p className="text-slate-400 text-xs sm:text-sm">
          Start free. Upgrade when ready. All plans paid once — no auto-renewals ever.
        </p>
      </div>

      {/* ── Not logged in ── */}
      {!user && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className="glass rounded-2xl p-4 border border-cyan-700/30 bg-cyan-900/10 mb-4">
          <p className="text-cyan-300 font-semibold text-sm">Browse plans without logging in</p>
          <p className="text-cyan-400/80 text-xs mt-1">
            Sign in only when you are ready to activate a plan.
          </p>
        </motion.div>
      )}

      {/* ── Pending plan banner ── */}
      {/* {hasPendingPlan && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-3 glass rounded-2xl p-4 border border-amber-700/40 bg-amber-900/10 mb-4">
          <Clock className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-amber-300 font-semibold text-sm">
              {PLAN_LABELS[storedPlanType as keyof typeof PLAN_LABELS]} — Pending Admin Activation
            </p>
            <p className="text-amber-400/70 text-xs mt-0.5 leading-relaxed">
              Your payment was received. Plan activates automatically once admin approves. No action needed!
            </p>
          </div>
        </motion.div>
      )} */}

      {/* ── Payment not configured notice ── */}
      {!upiConfigured && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-3 glass rounded-2xl p-4 border border-yellow-700/40 bg-yellow-900/10 mb-4">
          <Clock className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-yellow-300 font-semibold text-sm">Payment Gateway Setup In Progress</p>
            <p className="text-yellow-400/70 text-xs mt-0.5 leading-relaxed">
              UPI payment will be live shortly. Email us at{" "}
              <a href="mailto:justforknowingjk@gmail.com" className="underline text-yellow-300">
                justforknowingjk@gmail.com
              </a>{" "}
              to activate a plan manually.
            </p>
          </div>
        </motion.div>
      )}

      {/* ── Referral card ── */}
      {config?.features?.referral_system !== false &&
        userData?.referral?.status === "unactivated" && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="glass rounded-2xl p-4 sm:p-5 border border-green-700/30 bg-green-900/10 mb-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="flex-1">
                <h3 className="font-heading font-bold text-white mb-1">🎁 Get Plus FREE</h3>
                <p className="text-slate-400 text-xs sm:text-sm">
                  Share your code. 1 friend joins → you unlock Plus automatically.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <code className="font-mono font-bold text-electric bg-electric/10 border border-electric/20 px-3 py-2 rounded-xl text-sm">
                  {userData?.referral?.code ?? "—"}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(userData?.referral?.code ?? "");
                    toast.success("Code copied!");
                  }}
                  className="btn-ghost py-2 px-3 text-sm"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}

      {/* ── Plans grid: 2 cols mobile, 3 tablet, 5 desktop ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {ALL_PLANS.map((plan, i) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            i={i}
            config={config}
            effectivePlan={effectivePlan}
            storedPlanType={storedPlanType}
            user={user}
            loading={loading}
            upiConfigured={upiConfigured}
            trialEligibility={trialEntitlement?.trialEligibility ?? null}
            trialActive={trialEntitlement?.trial.active ?? false}
            trialExpiresAt={trialEntitlement?.trial.expiresAt ?? null}
            now={now}
            router={router}
            onSelect={(p) => { if (p.id === "plus") { setSelectedPlan({ ...p, price: planPrice(config, p) }); setShowModal(true); } }}
            onStartTrial={handleStartTrial}
          />
        ))}
      </div>

      {/* ── Footer note ── */}
      <div className="glass rounded-xl p-3 sm:p-4 text-center text-xs text-slate-500">
        {upiConfigured
          ? "💳 UPI payment · Verified within 2 hrs · No auto-charges · Cancel anytime"
          : "📩 Contact us at justforknowingjk@gmail.com to activate any plan manually"}
      </div>

      {/* ── Payment modal ── */}
      <AnimatePresence>
        {showModal && selectedPlan && (
          <PaymentModal
            onClose={() => { setShowModal(false); setSelectedPlan(null); }}
          />
        )}
      </AnimatePresence>
    </Shell>
  );
}

// ── Payment Modal (unchanged logic) ──────────────────────────────────────
