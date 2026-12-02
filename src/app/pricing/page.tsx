"use client";
import { type ReactNode, useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Upload, AlertTriangle, Copy, Clock } from "lucide-react";
import { useRouter } from "next/navigation";
import BrandLogo from "@/components/BrandLogo";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { type PlanType, type PlatformConfig, PLAN_LABELS } from "@/types";
import { getPlatformConfig } from "@/lib/platform-config";
import toast from "react-hot-toast";
import { loadTrialEligibility, startTrialFlow, withAuthIntent, type ClientEntitlement, type TrialEligibility } from "@/lib/trial-client";

const ALL_PLANS = [
  {
    id: "basic" as PlanType, name: "Basic", price: 0, duration: "1 Year",
    color: "from-slate-700 to-slate-600", popular: false, war: false,
    tagline: "For regular prep: tests, the daily test and your streak.",
  },
  {
    id: "plus" as PlanType, name: "Plus", price: 149, duration: "1 Year",
    color: "from-blue-700 to-blue-600", popular: true, war: false,
    tagline: "For daily study: full tests, solutions and a guided study path.",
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
          if (isCurrent || isPending || loading || effectivelyDisabled) return;
          if (!user) { router.push("/login?next=pricing"); return; }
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

  useEffect(() => { getPlatformConfig().then(setConfig); }, []);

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

  const upiId         = process.env.NEXT_PUBLIC_UPI_ID ?? "";
  const upiConfigured = upiId.length > 5 && upiId !== "yourname@phonepe";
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
            onSelect={(p) => { setSelectedPlan({ ...p, price: planPrice(config, p) }); setShowModal(true); }}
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
            plan={selectedPlan}
            upiConfigured={upiConfigured}
            upiId={upiId}
            onClose={() => { setShowModal(false); setSelectedPlan(null); }}
          />
        )}
      </AnimatePresence>
    </Shell>
  );
}

// ── Payment Modal (unchanged logic) ──────────────────────────────────────
interface PaymentModalProps {
  plan: (typeof ALL_PLANS)[0];
  upiConfigured: boolean;
  upiId: string;
  onClose: () => void;
}

function PaymentModal({ plan, upiConfigured, upiId, onClose }: PaymentModalProps) {
  const { user, getIdToken } = useAuth();
  const [step, setStep]           = useState<"info" | "qr" | "verify" | "done">(upiConfigured ? "qr" : "info");
  const [txnId, setTxnId]         = useState("");
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Build/revoke an object URL for the screenshot preview so students can
  // confirm they attached the right image before submitting — previously
  // there was no way to check besides the filename text.
  useEffect(() => {
    if (!screenshot) { setScreenshotPreview(null); return; }
    const url = URL.createObjectURL(screenshot);
    setScreenshotPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [screenshot]);

  const upiName = process.env.NEXT_PUBLIC_UPI_NAME ?? "JustKnown";
  const upiLink = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(upiName)}&am=${plan.price}&cu=INR&tn=JK_${plan.id.toUpperCase()}`;
  const qrUrl   = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiLink)}&bgcolor=ffffff&color=0A1628&margin=12`;

  const submit = async () => {
    if (txnId.trim().length < 6) { toast.error("Enter a valid transaction ID"); return; }
    setSubmitting(true);
    try {
      const token = await getIdToken();
      const fd = new FormData();
      fd.append("planType", plan.id);
      fd.append("amount", String(plan.price));
      fd.append("upiTxnId", txnId.trim().toUpperCase());
      fd.append("email", user?.email ?? "");
      if (screenshot) fd.append("screenshot", screenshot);
      const res  = await fetch("/api/payments", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: fd });
      const data = await res.json();
      if (data.success) setStep("done");
      else toast.error(data.error ?? "Submission failed. Try again.");
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-navy-950/95 backdrop-blur-md p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.92, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.92, y: 20, opacity: 0 }}
        className="glass rounded-3xl p-6 w-full max-w-sm relative"
      >
        <button onClick={onClose} className="absolute top-4 right-4 text-slate-500 hover:text-white">
          <X className="w-5 h-5" />
        </button>

        {/* NOT CONFIGURED */}
        {step === "info" && (
          <div className="text-center py-2">
            <div className="w-14 h-14 rounded-2xl bg-yellow-900/30 border border-yellow-700/40 flex items-center justify-center mx-auto mb-4">
              <Clock className="w-7 h-7 text-yellow-400" />
            </div>
            <h3 className="font-heading font-bold text-xl text-white mb-1">{plan.name} — ₹{plan.price}</h3>
            <p className="text-slate-500 text-xs mb-5">{plan.duration}</p>
            <div className="bg-yellow-900/20 border border-yellow-700/30 rounded-2xl px-4 py-4 mb-6 text-left">
              <p className="text-yellow-300 font-semibold text-sm mb-1.5">⚙️ Payment Setup In Progress</p>
              <p className="text-yellow-400/80 text-xs leading-relaxed">
                Our UPI QR will be live soon. Contact us and we'll activate your plan manually within 2 hours after you send the payment proof.
              </p>
            </div>
            <a
              href={`mailto:justforknowingjk@gmail.com?subject=Plan Activation - ${plan.name}&body=Hi JustKnown team,%0D%0A%0D%0AI want to activate the ${plan.name} (₹${plan.price}) plan.%0D%0A%0D%0AEmail: ${user?.email ?? ""}%0D%0AName: ${user?.displayName ?? ""}%0D%0A%0D%0APlease share payment details. Thank you!`}
              className="btn-primary w-full py-3 block text-center text-sm font-semibold"
            >
              📧 Email Us for Activation
            </a>
          </div>
        )}

        {/* QR CODE */}
        {step === "qr" && (
          <>
            <div className="flex items-center gap-3 mb-5">
              <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${plan.color} flex items-center justify-center flex-shrink-0`}>
                <BrandLogo className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="font-heading font-bold text-lg text-white leading-tight">Pay ₹{plan.price}</h3>
                <p className="text-slate-400 text-xs">{plan.name} · {plan.duration}</p>
              </div>
            </div>
            <div className="bg-white rounded-2xl p-3 w-fit mx-auto mb-3 shadow-lg">
              <img src={qrUrl} alt="UPI QR" className="w-48 h-48 block" />
            </div>
            <p className="text-center text-slate-400 text-xs mb-0.5">Scan with PhonePe / GPay / Paytm</p>
            <p className="text-center text-electric font-mono text-sm font-bold mb-5">{upiId}</p>
            <a href={upiLink} className="btn-primary w-full py-3 text-center block font-semibold mb-3">
              📱 Open UPI App Directly →
            </a>
            <button onClick={() => setStep("verify")} className="btn-ghost w-full py-2.5 text-sm">
              ✅ I've Paid — Submit Details
            </button>
          </>
        )}

        {/* VERIFY */}
        {step === "verify" && (
          <>
            <h3 className="font-heading font-bold text-xl text-white mb-1">Confirm Payment</h3>
            <p className="text-slate-400 text-xs mb-5">Enter the transaction ID from your UPI app.</p>
            <div className="space-y-4">
              <div>
                <label className="text-sm text-slate-400 mb-1.5 block">
                  Transaction ID <span className="text-red-400">*</span>
                </label>
                <input
                  value={txnId}
                  onChange={e => setTxnId(e.target.value.toUpperCase())}
                  className="input-dark font-mono tracking-widest"
                  placeholder="E.g. 428900000000"
                  maxLength={30}
                  autoFocus
                />
              </div>
              <div>
                <label className="text-sm text-slate-400 mb-1.5 block">
                  Screenshot <span className="text-slate-600">(recommended)</span>
                </label>
                {screenshotPreview ? (
                  <div className="relative rounded-xl overflow-hidden border border-green-700/40">
                    <img src={screenshotPreview} alt="Payment screenshot preview" className="w-full max-h-48 object-contain bg-navy-900" />
                    <button
                      onClick={() => { setScreenshot(null); if (fileRef.current) fileRef.current.value = ""; }}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-navy-950/80 border border-navy-700 flex items-center justify-center text-slate-300 hover:text-red-400 hover:border-red-700/50 transition-colors"
                      aria-label="Remove screenshot"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <div className="absolute bottom-0 inset-x-0 bg-navy-950/80 px-2.5 py-1 text-[11px] text-green-400 truncate">
                      ✓ {screenshot?.name}
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => fileRef.current?.click()}
                    className="btn-ghost w-full py-2.5 text-sm flex items-center justify-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    Upload Screenshot
                  </button>
                )}
                <input ref={fileRef} type="file" accept="image/*" className="hidden"
                  onChange={e => setScreenshot(e.target.files?.[0] ?? null)} />
              </div>
              <div className="flex items-start gap-2 bg-amber-900/20 border border-amber-700/30 rounded-xl px-3 py-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <p className="text-amber-400/90 text-xs">
                  Plan activates within <strong>2 hours</strong> of admin verification.
                </p>
              </div>
              <button
                onClick={submit}
                disabled={submitting || txnId.trim().length < 6}
                className="btn-primary w-full py-3 flex items-center justify-center gap-2 font-semibold disabled:opacity-40"
              >
                {submitting
                  ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Submitting...</>
                  : "Submit Payment →"}
              </button>
              <button onClick={() => setStep("qr")} className="text-slate-600 text-xs w-full text-center hover:text-white transition-colors">
                ← Back to QR
              </button>
            </div>
          </>
        )}

        {/* DONE */}
        {step === "done" && (
          <div className="text-center py-6">
            <div className="text-6xl mb-4">🎉</div>
            <h3 className="font-heading font-bold text-2xl text-white mb-2">Submitted!</h3>
            <p className="text-slate-400 text-sm mb-1">
              Your <span className="text-electric font-semibold">{plan.name}</span> will be activated within{" "}
              <strong className="text-white">2 hours</strong>.
            </p>
            <p className="text-slate-500 text-xs mb-6">Check your dashboard. Any issues? WhatsApp us.</p>
            <button onClick={onClose} className="btn-primary px-8 py-3">Back to Dashboard</button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
