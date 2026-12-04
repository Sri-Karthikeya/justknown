"use client";
import { db } from "@/lib/firebase";
import { ref, get, set, onValue, off } from "firebase/database";
import type { PlatformConfig } from "@/types";

const DEFAULT_CONFIG: PlatformConfig = {
  plans: {
    free: true,
    basic: true,
    plus: false,
    pro: false,
  },
  features: {
    daily_tests: true,
    weekly_tests: true,
    challenge_mode: true,
    war_mode: true,
    leaderboard: true,
    materials: true,
    ai_doubt_solving: true,
    weak_subject_analysis: true,
    rank_prediction: true,
    fast_revision: true,
    final_battle: true,
    referral_system: true,
    streak_tracking: true,
    performance_analytics: true,
    email_notifications: false,
    learning_paths: false,
  },
  pricing: {
    basic: 0,
    plus: 149,
    pro: 249,
  },
  maintenance: false,
  stats: { students: 50, tests: 1500, logins: 1200 },
};

export async function getPlatformConfig(): Promise<PlatformConfig> {
  try {
    const snap = await get(ref(db, "platform_config"));
    if (!snap.exists()) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...snap.val() };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function subscribeToPlatformConfig(
  callback: (config: PlatformConfig) => void
) {
  const configRef = ref(db, "platform_config");
  const handler = (snap: any) => {
    callback(snap.exists() ? { ...DEFAULT_CONFIG, ...snap.val() } : DEFAULT_CONFIG);
  };
  onValue(configRef, handler);
  return () => off(configRef, "value", handler);
}

export async function isFeatureEnabled(feature: keyof PlatformConfig["features"]): Promise<boolean> {
  const config = await getPlatformConfig();
  return config.features[feature] ?? true;
}

export async function isPlanEnabled(plan: keyof PlatformConfig["plans"]): Promise<boolean> {
  const config = await getPlatformConfig();
  return config.plans[plan] ?? true;
}
