


// ============================================================
// JustKnown — Global Types
// ============================================================

export type Branch = "CME" | "ECE" | "EEE" | "MECH" | "CIVIL";

export type PlanType =
  | "free"
  | "basic"
  | "plus"
  | "pro";

export type TestType =
  | "mock"
  | "sample"
  | "pyq"
  | "daily"
  | "weekly"
  | "subject_wise"
  | "important"
  | "most_expected"
  | "final_battle"
  | "real_sim"
  | "challenge"
  | "war_mode";

export type Difficulty = "easy" | "medium" | "hard" | "mixed";

export type PaymentStatus = "pending" | "verified" | "rejected";

export type ChallengeStatus = "pending" | "active" | "completed" | "expired";

// ---- User Profile ----
export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  branch: Branch;
  iconId: number;
  colorId: number;   // ← add this
  createdAt: number;
  lastLogin: number;
}

export interface UserPresence {
  isOnline: boolean;
  lastSeenAt: number;
}

export interface UserPlan {
  type: PlanType;
  activatedAt: number;
  expiresAt: number;
  paymentId?: string;
}

export interface UserTrial {
  plan: "plus";
  startedAt: number;
  expiresAt: number;
  claimId?: number;
}

export interface UserPaymentGrant {
  plan: "plus";
  source?: "payment";
  paymentId?: number;
  startsAt?: number;
  startedAt?: number;
  lifetime?: boolean;
  expiresAt?: number | null;
  revokedAt?: number | null;
}

export interface UserStreak {
  current: number;
  best: number;
  lastCompletedDate: string; // YYYY-MM-DD
  history: Record<string, boolean>;
}

export interface UserReferral {
  code: string;
status: "unactivated" | "activated" | "pending";
  usedBy?: string[];
  activatedAt?: number;
  referralCount: number;
}

export interface FullUser {
  profile: UserProfile;
  plan: UserPlan;
  trial?: UserTrial;
  grants?: Record<string, UserPaymentGrant>;
  streak: UserStreak;
  referral: UserReferral;
  presence?: UserPresence;
  progress?: {
    tests?: Record<string, TestProgress & {
      score?: number;
      accuracy?: number;
      completedAt?: number;
    }>;
    daily?: Record<string, {
      testId: number;
      completed: boolean;
      score?: number;
      completedAt?: number;
    }>;
  };
}

// ---- Tests & Questions ----
export interface Test {
  id: number;
  title: string;
  branchId: Branch;
  subjectId?: number | null;
  subjectName?: string | null;
  testType: TestType;
  difficulty: Difficulty;
  totalQuestions: number;
  durationMinutes: number;
  year?: number;
  tags?: string[];
  isActive: boolean;
  createdAt: string;
  // UI state
  userStatus?: "not_started" | "in_progress" | "completed";
  userScore?: number;
  userAccuracy?: number;
  isLocked?: boolean;
  requiredPlan?: PlanType;
}

export interface Question {
  id: number;
  testId: number;
  subjectId?: number | null;
  questionNo: number;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: "A" | "B" | "C" | "D";
  solution?: string; // only for 6m+ plans
  topic?: string;
  difficulty?: Difficulty;
  imageUrl?: string;
}

export interface TestProgress {
  testId: number;
  answers: Record<string, string>; // questionNo: selectedOption
  currentQuestion: number;
  timeRemaining: number;
  startedAt: number;
  status: "in_progress" | "completed";
}

export interface TestResult {
  testId: number;
  score: number;
  totalQuestions: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  accuracy: number;
  timeTaken: number;
  completedAt: number;
  subjectWise?: Record<string, { correct: number; total: number }>;
  answers: Record<string, string>;
}

// ---- Materials ----
export interface Material {
  id: number;
  branchId: Branch;
  subjectId?: number;
  title: string;
  materialType: "pdf_notes" | "pyq_pdf" | "formula_pdf" | "other";
  fileUrl: string;
  pages?: number;
  minPlan: PlanType;
  isActive: boolean;
  createdAt: string;
}

export interface Note {
  id: number;
  branchId: Branch;
  subjectId?: number;
  topic: string;
  title: string;
  content: string;
  noteType: "theory" | "quick_revision" | "summary" | "tips";
  minPlan: PlanType;
}

export interface Formula {
  id: number;
  branchId: Branch;
  topic: string;
  formulaName: string;
  formulaText: string;
  example?: string;
  minPlan: PlanType;
}

// ---- Leaderboard ----
export interface LeaderboardEntry {
  uid: string;
  name: string;
  score: number;
  accuracy: number;
  branch: Branch;
  iconId: number;
  rank?: number;
}

// ---- Challenge ----
export interface Challenge {
  id: string;
  challengerUid: string;
  challengerName: string;
  challengedUid: string;
  challengedName: string;
  testId: number;
  testTitle: string;
  status: ChallengeStatus;
  challengerScore?: number;
  challengerAccuracy?: number;
  challengedScore?: number;
  challengedAccuracy?: number;
  createdAt: number;
  expiresAt: number;
}

// ---- Payment ----
export interface Payment {
  id: number;
  uid: string;
  email: string;
  planType: PlanType;
  amount: number;
  upiTxnId?: string;
  screenshotUrl?: string;
  status: PaymentStatus;
  submittedAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

// ---- Platform Config (Admin controlled) ----
export interface PlatformConfig {
  // Enabled plans
  plans: {
    free: boolean;
    basic: boolean;
    plus: boolean;
    pro: boolean;
  };
  // Feature flags
  features: {
    daily_tests: boolean;
    weekly_tests: boolean;
    challenge_mode: boolean;
    war_mode: boolean;
    leaderboard: boolean;
    materials: boolean;
    ai_doubt_solving: boolean;
    weak_subject_analysis: boolean;
    rank_prediction: boolean;
    fast_revision: boolean;
    final_battle: boolean;
    referral_system: boolean;
    streak_tracking: boolean;
    performance_analytics: boolean;
    email_notifications: boolean;
    learning_paths?: boolean;
  };
  // Pricing
  pricing: {
    basic: number;
    plus: number;
    pro: number;
  };
  // Maintenance
  maintenance: boolean;
  maintenanceMessage?: string;
  // Stats shown on homepage
  stats: {
    students: number;
    tests: number;
    logins: number;
  };
  trial?: {
    enabled: boolean;
    hours: number;
  };
}

// ---- Plan Utils ----
export const PLAN_HIERARCHY: Record<PlanType, number> = {
  free: 0,
  basic: 1,
  plus: 2,
  pro: 3,
};

export const PLAN_LABELS: Record<PlanType, string> = {
  free: "Free",
  basic: "Basic",
  plus: "Plus",
  pro: "Pro",
};

export const PLAN_PRICES: Record<Exclude<PlanType, "free">, number> = {
  basic: 0,
  plus: 149,
  pro: 249,
};

// Every paid plan now grants exactly 1 year of access from activation.
// (Previously this table was unused by the actual activation code path —
// payments were activated with durationDays: null, i.e. lifetime — so this
// value now genuinely matters. See activatePlan() call sites.)
export const PLAN_DURATIONS: Record<PlanType, number> = {
  free: 365,
  basic: 365,
  plus: 365,
  pro: 365,
};

export const BRANCHES: { id: Branch; name: string; color: string }[] = [
  { id: "CME", name: "Computer Engineering", color: "#F97316" },
  { id: "ECE", name: "Electronics & Communication", color: "#5B54D6" },
  { id: "EEE", name: "Electrical Engineering", color: "#EAB308" },
  { id: "MECH", name: "Mechanical Engineering", color: "#8B5CF6" },
  { id: "CIVIL", name: "Civil Engineering", color: "#10B981" },
];

export function canAccessPlan(userPlan: PlanType, requiredPlan: PlanType): boolean {
  return PLAN_HIERARCHY[userPlan] >= PLAN_HIERARCHY[requiredPlan];
}

export function isPlanActive(plan: UserPlan): boolean {
  if (!plan || !plan.expiresAt) return false;
  return Date.now() < plan.expiresAt;
}

export function hasActivePlusPaymentGrant(
  grants: Record<string, UserPaymentGrant> | null | undefined,
  now = Date.now()
): boolean {
  return Object.values(grants ?? {}).some((grant) => {
    if (!grant || grant.plan !== "plus" || grant.revokedAt != null) return false;
    const startsAt = Number(grant.startsAt ?? grant.startedAt ?? 0);
    const isLifetime = grant.lifetime === true || grant.expiresAt == null;
    const expiresAt = typeof grant.expiresAt === "number" && Number.isFinite(grant.expiresAt)
      ? grant.expiresAt
      : null;
    if (!Number.isFinite(startsAt) || startsAt > now) return false;
    return isLifetime || (expiresAt !== null && expiresAt > now);
  });
}

export function getEffectivePlan(
  plan: UserPlan | null | undefined,
  trial?: UserTrial | null,
  grants?: Record<string, UserPaymentGrant> | null
): PlanType {
  let effectivePlan: PlanType =
    plan && isPlanActive(plan) && ["free", "basic", "plus", "pro"].includes(plan.type)
      ? plan.type
      : "free";

  const trialExpiresAt = Number(trial?.expiresAt);
  if (trial?.plan === "plus" && Number.isFinite(trialExpiresAt) && Date.now() < trialExpiresAt) {
    effectivePlan = PLAN_HIERARCHY.plus > PLAN_HIERARCHY[effectivePlan] ? "plus" : effectivePlan;
  }

  if (hasActivePlusPaymentGrant(grants)) {
    effectivePlan = PLAN_HIERARCHY.plus > PLAN_HIERARCHY[effectivePlan] ? "plus" : effectivePlan;
  }

  return effectivePlan;
}

// Collapses a PlanType into which schedule tier it should use for
// daily/weekly tests. Now that plan IDs *are* "basic"/"plus"/"pro" directly,
// this just maps "free" down to "basic" and passes everything else through.
// Keep this in sync with resolvePlanTier() in src/app/api/tests/daily/route.ts.
export type PlanTier = "basic" | "plus" | "pro";
export function getPlanTier(plan: PlanType): PlanTier {
  if (plan === "free") return "basic";
  return plan;
}

export const ICON_LIST = [
  "🎓", "📚", "⚡", "🔧", "💻", "🏆", "🎯", "🚀", "🔬", "⚙️",
  "🌟", "💡", "🔭", "📐", "📏", "🧮", "🔑", "🏅", "🎖️", "🥇",
  "🦁", "🐯", "🦅", "🦊", "🐉", "🦄", "🐺", "🦋", "🦁", "🐻‍❄️",
];

// ---- Streak ----
// `streak.current` in the DB is write-only: it's only ever touched by
// updateStreak() when the user completes a daily test, so if someone stops
// taking daily tests, `current` just sits at whatever it last was forever —
// there's nothing that ever decays it back to 0. That's the "streak shows 1
// even though I haven't tested in 3 days" bug.
//
// Real streak trackers (Duolingo, GitHub, Snapchat, ...) don't display the
// stored counter directly — they derive whether the streak is still alive
// from today's date vs. the last-completed date, every time it's shown.
// This is that derivation, used consistently by every screen (dashboard,
// profile, daily-test, war-mode) and by the admin panel.
export type StreakStatus =
  | "none"        // never completed a daily test
  | "done-today"  // already completed today — streak is safe
  | "at-risk"     // completed yesterday, not yet today — will expire at midnight
  | "expired";    // missed a day (or more) — streak is broken, `current` resets to 0

export interface EffectiveStreak {
  current: number;
  best: number;
  status: StreakStatus;
  lastCompletedDate: string | null;
}

function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getEffectiveStreak(
  streak: UserStreak | null | undefined,
  now: Date = new Date()
): EffectiveStreak {
  const best = streak?.best || 0;
  if (!streak || !streak.lastCompletedDate) {
    return { current: 0, best, status: "none", lastCompletedDate: null };
  }

  const today = dateKey(now);
  const yesterday = dateKey(new Date(now.getTime() - 86_400_000));

  if (streak.lastCompletedDate === today) {
    return { current: streak.current || 0, best, status: "done-today", lastCompletedDate: streak.lastCompletedDate };
  }
  if (streak.lastCompletedDate === yesterday) {
    return { current: streak.current || 0, best, status: "at-risk", lastCompletedDate: streak.lastCompletedDate };
  }
  // Missed a day or more — the streak is broken no matter what `current` says.
  return { current: 0, best, status: "expired", lastCompletedDate: streak.lastCompletedDate };
}
