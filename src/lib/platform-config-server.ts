import { adminDb } from "@/lib/firebase-admin";
import type { PlatformConfig } from "@/types";

const DEFAULT_CONFIG: PlatformConfig = {
  plans: { free: true, basic: true, plus: true, pro: true },
  features: { daily_tests: true, weekly_tests: true, challenge_mode: true, war_mode: true, leaderboard: true, materials: true, ai_doubt_solving: true, weak_subject_analysis: true, rank_prediction: true, fast_revision: true, final_battle: true, referral_system: true, streak_tracking: true, performance_analytics: true, email_notifications: false },
  pricing: { basic: 0, plus: 149, pro: 249 },
  maintenance: false,
  stats: { students: 50, tests: 1500, logins: 1200 },
};

export async function getServerPlatformConfig(): Promise<PlatformConfig> {
  try {
    const snapshot = await adminDb.ref("platform_config").once("value");
    if (!snapshot.exists()) return DEFAULT_CONFIG;
    const value = snapshot.val() as Partial<PlatformConfig>;
    return { ...DEFAULT_CONFIG, ...value, plans: { ...DEFAULT_CONFIG.plans, ...(value.plans || {}) }, features: { ...DEFAULT_CONFIG.features, ...(value.features || {}) }, pricing: { ...DEFAULT_CONFIG.pricing, ...(value.pricing || {}) }, stats: { ...DEFAULT_CONFIG.stats, ...(value.stats || {}) } };
  } catch {
    return DEFAULT_CONFIG;
  }
}
