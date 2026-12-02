"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signOut, sendEmailVerification } from "firebase/auth";
import { AlertCircle, CheckCircle, Mail } from "lucide-react";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/hooks/useAuth";
import { getIntent, safeNext, saveIntent, startTrialFlow, withAuthIntent } from "@/lib/trial-client";
import toast from "react-hot-toast";

function getRecentResendTimes(): number[] {
  try {
    const stored = JSON.parse(sessionStorage.getItem("jk_verify_resends") || "[]");
    if (!Array.isArray(stored)) return [];
    return stored.filter((time): time is number => typeof time === "number" && Date.now() - time < 60 * 60 * 1000);
  } catch {
    return [];
  }
}

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const intent = getIntent(searchParams.get("intent"));
  const nextRoute = safeNext(searchParams.get("next"));
  const { user, emailVerified, getIdToken, refreshVerification } = useAuth();
  const [resendSeconds, setResendSeconds] = useState(0);
  const [resendCount, setResendCount] = useState(0);
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [polling, setPolling] = useState(true);
  const [error, setError] = useState("");
  const completed = useRef(false);
  const pollStarted = useRef(Date.now());

  useEffect(() => {
    if (intent) saveIntent(intent);
  }, [intent]);

  useEffect(() => {
    const updateResendWindow = () => {
      const recent = getRecentResendTimes();
      setResendCount(recent.length);
      const lastSent = recent[recent.length - 1];
      setResendSeconds(lastSent ? Math.max(0, 60 - Math.floor((Date.now() - lastSent) / 1000)) : 0);
    };
    updateResendWindow();

    const timer = window.setInterval(updateResendWindow, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const continueVerified = useCallback(async () => {
    if (completed.current || !user || !emailVerified) return;
    completed.current = true;
    setError("");

    if (intent === "plus_trial") {
      const token = await getIdToken();
      if (!token) {
        completed.current = false;
        setError("Please log in again to continue.");
        return;
      }
      const result = await startTrialFlow(token, { autoStart: true });
      if (result.outcome === "started") toast.success("Your Plus trial has started.");
      else if (result.outcome === "active") toast.success("Your Plus trial is active.");
      else if (result.outcome === "used") toast("You have already used your free trial.");
      else if (result.outcome === "already_plus") toast("Your account already has Plus access.");
      else if (result.outcome === "error") {
        completed.current = false;
        setError(result.message);
        return;
      }
      saveIntent(null);
      router.replace(result.outcome === "used" ? "/pricing" : nextRoute);
      return;
    }

    saveIntent(null);
    router.replace(nextRoute);
  }, [emailVerified, getIdToken, intent, nextRoute, router, user]);

  useEffect(() => {
    if (emailVerified) void continueVerified();
  }, [continueVerified, emailVerified]);

  useEffect(() => {
    if (!user || emailVerified || !polling) return;
    const timer = window.setInterval(async () => {
      if (Date.now() - pollStarted.current >= 10 * 60 * 1000) {
        setPolling(false);
        return;
      }
      try {
        await refreshVerification();
      } catch {
        // Keep polling; the user can also check manually.
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [emailVerified, polling, refreshVerification, user]);

  const checkVerification = async () => {
    if (!user) return;
    setChecking(true);
    setError("");
    try {
      const verified = await refreshVerification();
      if (!verified) setError("We have not received verification yet. Check your email and try again.");
    } catch {
      setError("Could not check verification right now. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  const resend = async () => {
    if (!auth.currentUser || resendSeconds > 0 || resendCount >= 5) return;
    setResending(true);
    setError("");
    try {
      await sendEmailVerification(auth.currentUser, {
        url: window.location.href,
        handleCodeInApp: false,
      });
      const recent = [...getRecentResendTimes(), Date.now()];
      sessionStorage.setItem("jk_verify_resends", JSON.stringify(recent));
      setResendCount(recent.length);
      setResendSeconds(60);
      toast.success("Verification email sent.");
    } catch {
      setError("Could not send the verification email. Please try again shortly.");
    } finally {
      setResending(false);
    }
  };

  const signOutAndRegister = async () => {
    await signOut(auth);
    saveIntent(intent);
    router.push(withAuthIntent("/register", intent, nextRoute));
  };

  const loginHref = withAuthIntent("/login", intent, nextRoute);

  return (
    <main className="min-h-screen bg-navy-950 flex items-center justify-center px-4 py-10">
      <section className="glass rounded-2xl p-8 w-full max-w-md text-center">
        <div className="w-14 h-14 rounded-2xl bg-electric/10 flex items-center justify-center mx-auto mb-5">
          {emailVerified ? <CheckCircle className="w-7 h-7 text-green-400" /> : <Mail className="w-7 h-7 text-electric" />}
        </div>
        <h1 className="font-heading font-bold text-2xl text-white mb-2">
          {user ? "Verify your email" : "Email verification"}
        </h1>

        {!user ? (
          <>
            <p className="text-slate-400 text-sm mb-6">If you verified your email on another device, log in here to continue.</p>
            <Link href={loginHref} className="btn-primary inline-flex px-6 py-3">Log in to continue</Link>
          </>
        ) : (
          <>
            <p className="text-slate-400 text-sm mb-2">Use the verification link sent to</p>
            <p className="text-white font-medium mb-6 break-all">{user.email}</p>
            {error && (
              <div className="flex items-start gap-2 bg-red-900/20 border border-red-700/30 rounded-xl px-4 py-3 text-red-300 text-sm mb-5 text-left">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="grid gap-3">
              <button onClick={checkVerification} disabled={checking} className="btn-primary w-full py-3 disabled:opacity-50">
                {checking ? "Checking…" : "I have verified"}
              </button>
              <button onClick={resend} disabled={resending || resendSeconds > 0 || resendCount >= 5} className="btn-ghost w-full py-3 disabled:opacity-50">
                {resending ? "Sending…" : resendCount >= 5 ? "Resend limit reached" : resendSeconds > 0 ? `Resend in ${resendSeconds}s` : "Resend email"}
              </button>
              {!polling && <p className="text-slate-500 text-xs">Automatic checking paused after 10 minutes. Use “I have verified” to check again.</p>}
              <button onClick={signOutAndRegister} className="text-slate-500 hover:text-white text-sm py-2">
                Wrong email? Sign out and register again
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailContent />
    </Suspense>
  );
}
