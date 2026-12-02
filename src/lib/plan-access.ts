/**
 * Plan access is an exact whitelist, not a hierarchy. A user can access tests
 * tagged with their active plan and tests tagged free.
 */
export function accessiblePlansFor(plan: string): string[] {
  if (!plan || plan === "free") return ["free"];
  return [plan, "free"];
}
