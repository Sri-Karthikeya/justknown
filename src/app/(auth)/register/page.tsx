
"use client";
import { Suspense } from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Mail, Lock, User, Eye, EyeOff, Gift, AlertCircle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import BranchSelectModal from "@/components/auth/BranchSelectModal";
import { getGoogleAuthErrorMessage } from "@/lib/auth-errors";
import { auth } from "@/lib/firebase"; // ← THIS LINE IS NEW
import toast from "react-hot-toast";
import { getIntent, safeNext, saveIntent, startTrialFlow, withAuthIntent } from "@/lib/trial-client";

function RegisterPageInner() {
  const { register, registerWithGoogle } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const intent = getIntent(searchParams.get("intent"));
  const rawNext = searchParams.get("next");
  const nextRoute = rawNext === "pricing" ? "/pricing" : safeNext(rawNext);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [referral, setReferral] = useState("");
  const [googleReferral, setGoogleReferral] = useState("");
  const [showGoogleReferral, setShowGoogleReferral] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const [error, setError] = useState("");
  const [showBranchModal, setShowBranchModal] = useState(false);

  useEffect(() => {
    if (intent) saveIntent(intent);
  }, [intent]);

const handleRegister = async (e: React.FormEvent) => {
  e.preventDefault();
  if (password.length < 8) { setError("Password must be at least 8 characters"); return; }
  setError("");
  setLoading(true);
  setLoadingText("Creating your account...");
  try {
    await register(email, password, name);
    if (referral.trim()) {
      setLoadingText("Applying referral...");
      // Must get token AFTER register() so auth.currentUser is set
      const token = await auth.currentUser?.getIdToken();
      if (token) {
        await fetch("/api/referral/apply", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`,
          },
          body: JSON.stringify({ code: referral.trim().toUpperCase() }),
        });
      }
    }
    if (intent === "plus_trial") {
      router.push(withAuthIntent("/verify-email", intent, nextRoute));
      return;
    }
    setLoadingText("Opening profile setup...");
    setShowBranchModal(true);
  } catch (err: any) {
    if (err?.code === "auth/verification-email-failed") {
      router.push(withAuthIntent("/verify-email", intent, nextRoute));
      return;
    }
    const msg = err.code === "auth/email-already-in-use"
      ? "Email already registered. Try logging in."
      : "Registration failed. Try again.";
    setError(msg);
  } finally {
    setLoading(false);
    setLoadingText("");
  }
};

  const handleGoogle = async () => {
    setError("");
    setLoading(true);
    setLoadingText("Connecting Google...");
    try {
      const isNew = await registerWithGoogle(setLoadingText);
      if (intent === "plus_trial") {
        const token = await auth.currentUser?.getIdToken();
        if (token) {
          let result = await startTrialFlow(token, { autoStart: isNew });
          if (result.outcome === "needs_verification") {
            router.push(withAuthIntent("/verify-email", intent, nextRoute));
            return;
          }
          if (result.outcome === "confirm") {
            if (window.confirm(`Start your ${result.entitlement.trialHours}-hour Plus trial? No payment is needed.`)) {
              result = await startTrialFlow(token, { autoStart: true });
            } else {
              saveIntent(null);
            }
          }
          if (result.outcome === "started") toast.success("Your Plus trial has started.");
          else if (result.outcome === "active") toast.success("Your Plus trial is active.");
          else if (result.outcome === "used") toast("You have already used your free trial.");
          else if (result.outcome === "error") toast.error(result.message);
        }
      }
      if (googleReferral.trim()) {
        setLoadingText("Applying referral...");
        // Must get token AFTER registerWithGoogle() so auth.currentUser is set
        const token = await auth.currentUser?.getIdToken();
        if (token) {
          await fetch("/api/referral/apply", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`,
            },
            body: JSON.stringify({ code: googleReferral.trim().toUpperCase() }),
          });
        }
      }
      setShowBranchModal(true);
    } catch (err: unknown) {
      setError(getGoogleAuthErrorMessage(err as { code?: string; message?: string }));
    } finally {
      setLoading(false);
      setLoadingText("");
    }
  };

  const handleBranchSet = () => {
    saveIntent(null);
    router.push(nextRoute);
  };

  return (
    <>
      <div className="min-h-screen bg-navy-950 flex items-center justify-center px-4 py-10 lg:mt-0 lg:pt-12 mt:0 relative overflow-hidden">
        <div className="absolute top-20 right-1/4 w-80 h-80 bg-electric/5 rounded-full blur-[100px]" />
        <div className="absolute bottom-20 left-1/4 w-60 h-60 bg-cyan/5 rounded-full blur-[80px]" />

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          <div className="text-center mb-8">
            <Link href="/" className="inline-flex items-center gap-2 mb-6 group shrink-0">
              <div className="w-7 h-7 rounded-xl bg-violet-brand/15 border border-violet-brand/30 flex items-center justify-center">
                <span className="font-display font-bold text-violet-brand text-sm leading-none">jk</span>
              </div>
              <div className="flex flex-col leading-none">
                <span className="font-display font-bold text-cream-100 text-base tracking-tight">JustKnown</span>
              </div>
            </Link>
            <h1 className="font-heading font-bold text-3xl text-white mb-2">Start preparing free</h1>
            <p className="text-slate-400">Join 1,200+ students cracking ECET 2027</p>
          </div>

          <div className="glass rounded-2xl p-8">
            <button
              onClick={handleGoogle}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl py-3 text-sm font-medium text-white transition-colors mb-6 disabled:opacity-70 disabled:cursor-wait"
            >
              {loading ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
              )}
              {loading ? loadingText || "Creating account..." : "Sign up with Google"}
            </button>

            {/* Referral code for Google signup — only applied when signing up via Google */}
            <div className="mb-6 -mt-3">
              {!showGoogleReferral ? (
                <button
                  type="button"
                  onClick={() => setShowGoogleReferral(true)}
                  className="flex items-center gap-1.5 text-xs text-amber-400/80 hover:text-amber-300 transition-colors mx-auto"
                >
                  <Gift className="w-3.5 h-3.5" />
                  Have a referral code?
                </button>
              ) : (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="overflow-hidden"
                >
                  <div className="relative rounded-xl p-[1px] bg-gradient-to-r from-amber-500/40 via-orange-500/30 to-amber-500/40">
                    <div className="relative bg-navy-900 rounded-[11px]">
                      <Gift className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-400" />
                      <input
                        type="text"
                        value={googleReferral}
                        onChange={(e) => setGoogleReferral(e.target.value)}
                        className="input-dark pl-10 uppercase tracking-widest bg-transparent border-0"
                        placeholder="JK-XXXX-XXXX"
                        autoFocus
                      />
                    </div>
                  </div>
                  {googleReferral ? (
                    <p className="text-amber-400 text-xs mt-1.5 flex items-center gap-1">
                      <span>✓</span> Applied automatically when you continue with Google
                    </p>
                  ) : (
                    <p className="text-slate-600 text-xs mt-1.5">Applied automatically when you continue with Google</p>
                  )}
                </motion.div>
              )}
            </div>

            <div className="flex items-center gap-4 mb-6">
              <div className="flex-1 h-px bg-navy-700" />
              <span className="text-slate-500 text-xs">or email</span>
              <div className="flex-1 h-px bg-navy-700" />
            </div>

            <form onSubmit={handleRegister} className="space-y-4">
              {error && (
                <div className="flex items-center gap-2 bg-red-900/20 border border-red-700/30 rounded-xl px-4 py-3 text-red-400 text-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  {error}
                </div>
              )}
              {loading && loadingText && (
                <div className="flex items-center gap-2 bg-electric/10 border border-electric/20 rounded-xl px-4 py-3 text-electric-light text-sm">
                  <span className="w-4 h-4 border-2 border-electric/30 border-t-electric-light rounded-full animate-spin flex-shrink-0" />
                  <span>{loadingText}</span>
                </div>
              )}

              <div>
                <label className="block text-sm text-slate-400 mb-1.5">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)}
                    className="input-dark pl-10" placeholder="Your name" required />
                </div>
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                    className="input-dark pl-10" placeholder="you@example.com" required />
                </div>
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input type={showPw ? "text" : "password"} value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-dark pl-10 pr-10" placeholder="Min 8 characters" required />
                  <button type="button" onClick={() => setShowPw(!showPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white">
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-1.5">
                  Referral Code <span className="text-slate-600">(optional — make your friend get Plus free!)</span>
                </label>
                <div className="relative">
                  <Gift className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input type="text" value={referral} onChange={(e) => setReferral(e.target.value)}
                    className="input-dark pl-10 uppercase tracking-widest" placeholder="JK-XXXX-XXXX" />
                </div>
                {referral && (
                  <p className="text-green-400 text-xs mt-1 flex items-center gap-1">
                    <span>✓</span> Friend gets Plus when you join!
                  </p>
                )}
              </div>

              <button type="submit" disabled={loading}
                className="btn-primary w-full py-3.5 flex items-center justify-center gap-2 disabled:cursor-wait">
                {loading
                  ? (
                    <>
                      <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>{loadingText || "Creating account..."}</span>
                    </>
                  )
                  : "Create Free Account"}
              </button>
            </form>

            <p className="text-center text-slate-500 text-sm mt-6">
              Already registered?{" "}
              <Link href={intent ? withAuthIntent("/login", intent, nextRoute) : "/login"} className="text-electric hover:text-electric-light">Login</Link>
            </p>
            <p className="text-center text-slate-600 text-xs mt-3">
              By registering you agree to our{" "}
              <Link href="/terms" className="underline hover:text-slate-400">Terms</Link>
              {" "}and{" "}
              <Link href="/privacy" className="underline hover:text-slate-400">Privacy Policy</Link>
            </p>
          </div>
        </motion.div>
      </div>

      {showBranchModal && <BranchSelectModal onComplete={handleBranchSet} />}
    </>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterPageInner />
    </Suspense>
  );
}
