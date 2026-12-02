
"use client";
import { createContext, useContext, useEffect, useState, useRef, ReactNode } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  sendEmailVerification,
  linkWithCredential,
  EmailAuthProvider,
  User,
  updateProfile,
} from "firebase/auth";
import { ref, get, set, update, onValue, off, onDisconnect, serverTimestamp } from "firebase/database";
import { auth, db } from "@/lib/firebase";
import type { FullUser, Branch } from "@/types";
import { getEffectivePlan } from "@/types";
import { subscribeToPlatformConfig } from "@/lib/platform-config";
import type { PlatformConfig } from "@/types";

const PLAN_FALLBACK: Record<string, string> = {
  plus: "basic",
  pro:  "plus",
};

interface AuthContextType {
  user: User | null;
  userData: FullUser | null;
  loading: boolean;
  emailVerified: boolean;
  effectivePlan: string;
  storedPlanType: string;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  registerWithGoogle: (onStatus?: (message: string) => void) => Promise<boolean>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  setBranch: (branch: Branch) => Promise<void>;
  refreshUserData: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  refreshVerification: () => Promise<boolean>;
  // Lets a Google-signed-in user add an email/password credential to their
  // SAME account, so it can be used with either sign-in method going forward.
  linkEmailPassword: (password: string) => Promise<void>;
  hasPasswordProvider: boolean;
  // Already subscribed to internally for plan calculations — exposed so
  // other pages (e.g. the homepage) don't need their own duplicate
  // real-time subscription to the same config path.
  platformConfig: PlatformConfig | null;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

async function createServerProfile(token: string, name?: string) {
  const res = await fetch("/api/auth/profile", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: name ? JSON.stringify({ name }) : "{}",
  });

  if (!res.ok) {
    throw new Error("Could not create user profile");
  }
}

function verificationContinueUrl(): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
  const target = new URL("/verify-email", baseUrl);
  const current = new URLSearchParams(window.location.search);
  const intent = current.get("intent") || window.sessionStorage.getItem("jk_intent");
  const next = current.get("next");
  if (intent === "plus_trial" || intent === "plus_pay") target.searchParams.set("intent", intent);
  if (next) target.searchParams.set("next", next);
  return target.toString();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [userData, setUserData] = useState<FullUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig | null>(null);

  // Only true while register() is writing the DB record.
  // Lets onAuthStateChanged skip its DB check for email register
  // (since the record won't exist yet when it fires).
  const emailRegisterInProgress = useRef(false);

  useEffect(() => {
    const unsub = subscribeToPlatformConfig(setPlatformConfig);
    return unsub;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {

        // Email register: DB record doesn't exist yet when this fires.
        // register() will write the record and call setUser itself — skip here.
        if (emailRegisterInProgress.current) {
          setLoading(false);
          return;
        }

        // For ALL other cases (email login, Google login, page refresh):
        // check DB before touching anything. This is the single source of truth.
        // If no record exists, this user has no KnowRen account — do nothing.
        // loginWithGoogle will call signOut() + throw "No account found".
        //
        // PERF: this used to be 3 sequential round-trips (get profile → get
        // full user data → wait for a plan-upgrade write) before the UI was
        // allowed to show the logged-in view, which is why login/refresh felt
        // slow. Now it's a single read of the full record, and the two writes
        // (plan upgrade, lastLogin) fire in the background without blocking
        // setUser/setLoading — the UI updates the instant we have the data.
        const fullSnap = await get(ref(db, `2027users/${firebaseUser.uid}`));
        if (!fullSnap.exists() || !fullSnap.child("profile").exists()) {
          // No record — don't setUser, don't write anything, don't touch presence.
          // loginWithGoogle handles the signOut + error throw.
          setLoading(false);
          return;
        }

        // Confirmed KnowRen user — set state immediately from the data we
        // already have, don't wait on any writes.
        setUserData(fullSnap.val());
        setUser(firebaseUser);
        setEmailVerified(firebaseUser.emailVerified);
        setLoading(false);

        void firebaseUser
          .getIdToken()
          .then((token) => createServerProfile(token))
          .catch(() => {});
        return;

      } else {
        setUser(null);
        setUserData(null);
        setEmailVerified(false);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Real-time listener — keeps userData fresh
  useEffect(() => {
    if (!user) return;
    const userRef = ref(db, `2027users/${user.uid}`);
    const handler = (snap: any) => {
      if (snap.exists()) setUserData(snap.val());
    };
    onValue(userRef, handler);
    return () => off(userRef, "value", handler);
  }, [user?.uid]);

  useEffect(() => {
    const expiresAt = Number(userData?.trial?.expiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return;
    const timer = window.setTimeout(() => {
      setUserData((current) => current ? { ...current } : current);
    }, expiresAt - Date.now() + 20);
    return () => window.clearTimeout(timer);
  }, [userData?.trial?.expiresAt]);

  // Presence tracking
  useEffect(() => {
    if (!user) return;
    const presenceRef = ref(db, `2027users/${user.uid}/presence`);
    const connectedRef = ref(db, ".info/connected");
    let disconnectHandler: ReturnType<typeof onDisconnect> | null = null;

    const unsubscribe = onValue(connectedRef, async (snap) => {
      if (snap.val() !== true) return;
      disconnectHandler = onDisconnect(presenceRef);
      try {
        await disconnectHandler.update({
          isOnline: false,
          lastSeenAt: serverTimestamp(),
        });
      } catch {}
      update(presenceRef, { isOnline: true, lastSeenAt: Date.now() }).catch(() => {});
    });

    return () => {
      unsubscribe();
      disconnectHandler?.cancel().catch(() => {});
      update(presenceRef, { isOnline: false, lastSeenAt: Date.now() }).catch(() => {});
    };
  }, [user?.uid]);

  const loadUserData = async (uid: string) => {
    const snap = await get(ref(db, `2027users/${uid}`));
    if (snap.exists()) setUserData(snap.val());
  };

  // ── Email/password login ── unchanged
  const login = async (email: string, password: string) => {
    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, email, password);
    } catch (err: any) {
      // Sign-in failed. This is often a 2026-era account that only ever
      // used Google Sign-In and has no password credential at all — not
      // actually a wrong password. Check the account's real sign-in
      // methods (via the server, since client-side lookups are blocked
      // by Firebase's email-enumeration protection) and give a clear
      // answer instead of the raw Firebase error.
      try {
        const res = await fetch("/api/auth/check-provider", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json().catch(() => null);
        if (data?.providers?.includes("google.com") && !data.providers.includes("password")) {
          const e = new Error("This account uses Google Sign-In") as any;
          e.code = "auth/google-only-account";
          throw e;
        }
      } catch (checkErr: any) {
        if (checkErr?.code === "auth/google-only-account") throw checkErr;
        // Provider check itself failed (network, etc) — fall through to original error.
      }
      throw err;
    }

    const snap = await get(ref(db, `2027users/${cred.user.uid}/profile`));
    if (!snap.exists()) {
      await signOut(auth);
      const err = new Error("No account found") as any;
      err.code = "auth/no-account";
      throw err;
    }
    // onAuthStateChanged handles setUser since record exists
  };

  // Adds a password credential to the CURRENTLY signed-in user (typically
  // someone who just signed in with Google). After this succeeds, the same
  // account/UID/data can be accessed with either Google or email+password —
  // no new account is created, nothing is duplicated.
  const linkEmailPassword = async (password: string) => {
    if (!auth.currentUser) {
      const e = new Error("You need to be signed in first") as any;
      e.code = "auth/no-current-user";
      throw e;
    }
    const email = auth.currentUser.email;
    if (!email) {
      const e = new Error("This account has no email on file") as any;
      e.code = "auth/no-email";
      throw e;
    }
    const credential = EmailAuthProvider.credential(email, password);
    await linkWithCredential(auth.currentUser, credential);
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setEmailVerified(auth.currentUser.emailVerified);
    // Refresh so providerData reflects the newly linked credential.
    setUser(auth.currentUser);
  };

  const hasPasswordProvider =
    user?.providerData?.some((p) => p.providerId === "password") ?? false;

  // ── Email/password register ──
  // Sets flag so onAuthStateChanged skips the DB check while we write the record.
  // After write completes, manually calls setUser (onAuthStateChanged already fired
  // and returned early, so we must set state ourselves here).
  const register = async (email: string, password: string, name: string) => {
    emailRegisterInProgress.current = true;
    try {
      let cred;
      try {
        cred = await createUserWithEmailAndPassword(auth, email, password);
      } catch (err: any) {
        if (err?.code !== "auth/email-already-in-use") throw err;

        // This email already has a Firebase Auth account. It might be the same
        // person retrying an interrupted signup (same password), or it might be
        // someone else's account entirely (different/unknown password).
        let existingCred;
        try {
          existingCred = await signInWithEmailAndPassword(auth, email, password);
        } catch {
          // Password doesn't match — this is genuinely someone else's account.
          // Surface it as "email already in use" instead of a raw 400/wrong-password error.
          throw err;
        }

        const existingSnap = await get(ref(db, `2027users/${existingCred.user.uid}/profile`));
        if (existingSnap.exists()) {
          await signOut(auth);
          throw err;
        }

        cred = existingCred;
      }

      await updateProfile(cred.user, { displayName: name });
      const token = await cred.user.getIdToken();
      await createServerProfile(token, name);
      let verificationEmailFailed = false;
      try {
        await sendEmailVerification(cred.user, {
          url: verificationContinueUrl(),
          handleCodeInApp: false,
        });
      } catch {
        verificationEmailFailed = true;
      }

      // Record written — now safe to set user state
      setUser(cred.user);
      setEmailVerified(cred.user.emailVerified);
      await loadUserData(cred.user.uid);
      if (verificationEmailFailed) {
        const error = new Error("Your account is ready, but the verification email could not be sent. Please resend it.") as Error & { code?: string };
        error.code = "auth/verification-email-failed";
        throw error;
      }
    } finally {
      emailRegisterInProgress.current = false;
    }
  };

  // ── Google login ── unchanged logic, onAuthStateChanged now handles the guard
  const registerWithGoogle = async (onStatus?: (message: string) => void) => {
    emailRegisterInProgress.current = true;
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      onStatus?.("Setting up your JustKnown profile...");
      const snap = await get(ref(db, `2027users/${cred.user.uid}/profile`));
      const isNew = !snap.exists();

      if (isNew) {
        onStatus?.("Creating your study record...");
        await createServerProfile(
          await cred.user.getIdToken(),
          cred.user.displayName || "Student"
        );
      }

      onStatus?.("Opening profile setup...");
      setUser(cred.user);
      setEmailVerified(cred.user.emailVerified);
      await loadUserData(cred.user.uid);
      return isNew;
    } finally {
      emailRegisterInProgress.current = false;
    }
  };

  const loginWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    const snap = await get(ref(db, `2027users/${cred.user.uid}/profile`));
    if (!snap.exists()) {
      await signOut(auth);
      const err = new Error("No account found") as any;
      err.code = "auth/no-account";
      throw err;
    }
    // onAuthStateChanged already set user state since record exists
  };

  const logout = async () => {
    await signOut(auth);
    setUserData(null);
  };

  const setBranch = async (branch: Branch) => {
    if (!user) return;
    await update(ref(db, `2027users/${user.uid}/profile`), { branch });
    const code = `JK-${user.displayName?.substring(0, 4).toUpperCase() || "USER"}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    await set(ref(db, `2027users/${user.uid}/referral`), {
      code,
      status: "unactivated",
      usedBy: [],
      referralCount: 0,
    });
    await set(ref(db, `2027referral_codes/${code}`), {
      ownerUid: user.uid,
      status: "unactivated",
    });
  };

  const refreshUserData = async () => {
    if (user) await loadUserData(user.uid);
  };

  const getIdToken = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return null;
    return currentUser.getIdToken();
  };

  const refreshVerification = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return false;
    await currentUser.reload();
    await currentUser.getIdToken(true);
    setUser(currentUser);
    setEmailVerified(currentUser.emailVerified);
    return currentUser.emailVerified;
  };

  const storedPlanType = userData?.plan
    ? getEffectivePlan(userData.plan)
    : "free";

  const effectivePlanFromSources = getEffectivePlan(
    userData?.plan,
    userData?.trial,
    userData?.grants
  );
  const hasActivePaymentGrant = Object.values(userData?.grants ?? {}).some((grant) => {
    if (!grant || grant.plan !== "plus" || grant.revokedAt != null) return false;
    const startsAt = Number(grant.startsAt ?? grant.startedAt ?? 0);
    const expiresAt = grant.expiresAt === null ? null : Number(grant.expiresAt);
    return Number.isFinite(startsAt) && startsAt <= Date.now() &&
      (expiresAt === null || (Number.isFinite(expiresAt) && expiresAt > Date.now()));
  });

  const effectivePlan = (() => {
    if (effectivePlanFromSources === "free") return "free";
    if (!platformConfig) return effectivePlanFromSources;

    let visiblePlan: string = effectivePlanFromSources;
    while (
      platformConfig.plans[visiblePlan as keyof typeof platformConfig.plans] === false &&
      !(visiblePlan === "plus" && hasActivePaymentGrant)
    ) {
      visiblePlan = PLAN_FALLBACK[visiblePlan] ?? "free";
    }
    return visiblePlan;
  })();

  return (
    <AuthContext.Provider
      value={{
        user,
        userData,
        loading,
        emailVerified,
        effectivePlan,
        storedPlanType,
        login,
        register,
        registerWithGoogle,
        loginWithGoogle,
        logout,
        setBranch,
        refreshUserData,
        getIdToken,
        refreshVerification,
        linkEmailPassword,
        hasPasswordProvider,
        platformConfig,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
