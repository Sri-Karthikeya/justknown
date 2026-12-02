"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Mail, Lock, Eye, EyeOff, AlertCircle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getGoogleAuthErrorMessage } from "@/lib/auth-errors";
import { getIntent, safeNext, saveIntent, startTrialFlow, withAuthIntent } from "@/lib/trial-client";
import toast from "react-hot-toast";

import { Suspense } from 'react'

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />  {/* component with useSearchParams() moves here */}
    </Suspense>
  )
}

function LoginContent() {
  const { login, loginWithGoogle, getIdToken } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const intent = getIntent(searchParams.get("intent"));
  const nextParam = searchParams.get("next");
  const nextRoute = nextParam === "pricing" ? "/pricing" : nextParam === "syllabus" ? "/syllabus" : safeNext(nextParam);

  useEffect(() => {
    if (intent) saveIntent(intent);
  }, [intent]);

  const finishLogin = async () => {
    if (intent !== "plus_trial") {
      saveIntent(null);
      router.push(nextRoute);
      return;
    }

    saveIntent(intent);
    const token = await getIdToken();
    if (!token) {
      setError("Please sign in again to continue.");
      return;
    }

    let result = await startTrialFlow(token);
    if (result.outcome === "needs_verification") {
      router.push(withAuthIntent("/verify-email", intent, nextRoute));
      return;
    }
    if (result.outcome === "confirm") {
      if (window.confirm(`Start your ${result.entitlement.trialHours}-hour Plus trial? No payment is needed.`)) {
        result = await startTrialFlow(token, { autoStart: true });
      } else {
        saveIntent(null);
        router.push(nextRoute);
        return;
      }
    }

    if (result.outcome === "started") toast.success("Your Plus trial has started.");
    else if (result.outcome === "active") toast.success("Your Plus trial is active.");
    else if (result.outcome === "used") toast("You have already used your free trial.");
    else if (result.outcome === "already_plus") toast("Your account already has Plus access.");
    else if (result.outcome === "error") {
      setError(result.message);
      return;
    }
    saveIntent(null);
    router.push(result.outcome === "used" ? "/pricing" : nextRoute);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
      await finishLogin();
    } catch (err: any) {
      const msg =
        err.code === "auth/google-only-account"
          ? "This account was created with Google. Continue with Google below, then you can set a password from Profile → Security to enable email login too."
          : err.code === "auth/invalid-credential"
            ? "Invalid email or password."
            : err.code === "auth/too-many-requests"
              ? "Too many attempts. Try again later."
              : err.code === "auth/no-account" || err.code === "auth/legacy-user"
                ? "No account found with these credentials. Please register first."
                : "Login failed. Check your credentials.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError("");
    setLoading(true);
    try {
      await loginWithGoogle();
      await finishLogin();
    } catch (err: unknown) {
      const e = err as any;
      if (e?.code === "auth/no-account") {
        setError("No account found. Please register first — it's free!");
      } else {
        setError(getGoogleAuthErrorMessage(e));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center px-4 py-10 lg:mt-0 lg:pt-12 mt:0 relative overflow-hidden">
      {/* BG effects */}
      <div className="absolute top-10 left-1/3 w-80 h-80 bg-electric/5 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-20 right-1/4 w-60 h-60 bg-cyan/5 rounded-full blur-[80px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md relative z-10"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2 mb-6 group shrink-0">
            <div className="w-7 h-7 rounded-xl bg-violet-brand/15 border border-violet-brand/30 flex items-center justify-center">
              <span className="font-display font-bold text-violet-brand text-sm leading-none">jk</span>
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-display font-bold text-cream-100 text-base tracking-tight">JustKnown</span>
            </div>
          </Link>
          <h1 className="font-heading font-bold text-3xl text-white mb-2">Welcome back</h1>
          <p className="text-slate-400">Continue your ECET 2027 preparation</p>
        </div>

        <div className="glass rounded-2xl p-8">

          {/* Error box — shows for BOTH email and Google errors */}
          {error && (
            <div className="flex items-start gap-2 bg-red-900/20 border border-red-700/30 rounded-xl px-4 py-3 text-red-400 text-sm mb-5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Google login */}
          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            className="relative z-10 w-full min-h-12 flex items-center justify-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl px-4 py-3 text-sm font-medium text-white transition-colors mb-6 disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation"
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin pointer-events-none" />
            ) : (
              <svg className="w-5 h-5 pointer-events-none" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
            )}
            <span className="pointer-events-none">Continue with Google</span>
          </button>

          <div className="flex items-center gap-4 mb-6">
            <div className="flex-1 h-px bg-navy-700" />
            <span className="text-slate-500 text-xs">or email</span>
            <div className="flex-1 h-px bg-navy-700" />
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm text-slate-400 mb-1.5">Email</label>
              <div className="relative">
                <Mail className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-dark"
                  placeholder="you@example.com"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm text-slate-400 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-dark pl-10 pr-10"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3.5 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                "Login to JustKnown"
              )}
            </button>
          </form>

          <p className="text-center text-slate-500 text-sm mt-6">
            New student?{" "}
            <Link href={intent ? withAuthIntent("/register", intent, nextRoute) : "/register"} className="text-electric hover:text-electric-light">
              Register free
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
