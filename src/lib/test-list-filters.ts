import type { TestType } from "@/types";

export const TEST_TYPE_VALUES: readonly TestType[] = [
  "mock", "sample", "pyq", "daily", "weekly", "subject_wise", "important",
  "most_expected", "final_battle", "real_sim", "challenge", "war_mode",
];

const testTypeSet = new Set<string>(TEST_TYPE_VALUES);

export function parseTestTypeExclusions(value: string | null): TestType[] {
  if (!value) return [];
  return Array.from(new Set(value.split(",").map((item) => item.trim().toLowerCase()).filter((item): item is TestType => testTypeSet.has(item))));
}

export function includePlusAccessForBasic(plans: string[]): string[] {
  return Array.from(new Set([...plans, ...(plans.includes("basic") ? ["plus"] : [])]));
}

export function parsePositiveQueryId(value: string | null): number | null | "invalid" {
  if (value === null) return null;
  if (!/^[1-9]\d*$/.test(value)) return "invalid";
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : "invalid";
}
