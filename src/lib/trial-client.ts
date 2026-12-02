export type TrialEligibility =
  | "eligible"
  | "needs_email_verification"
  | "used"
  | "already_plus"
  | "disabled";

export interface ClientEntitlement {
  effectivePlan: string;
  trial: { active: boolean; used: boolean; expiresAt: number | null };
  trialEligibility: TrialEligibility;
  trialHours: number;
  emailVerified: boolean;
}

export type TrialFlowResult =
  | { outcome: "confirm"; entitlement: ClientEntitlement }
  | { outcome: "started"; entitlement?: ClientEntitlement }
  | { outcome: "active"; entitlement: ClientEntitlement }
  | { outcome: "needs_verification" }
  | { outcome: "used" }
  | { outcome: "already_plus" }
  | { outcome: "disabled" }
  | { outcome: "error"; message: string };

export function safeNext(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return "/dashboard";
  }
  const firstSegment = raw.slice(1).split(/[/?#]/, 1)[0];
  if (firstSegment.includes(":")) return "/dashboard";

  try {
    const base = "https://justknown.invalid";
    const url = new URL(raw, base);
    if (url.origin !== base) return "/dashboard";
    const allowed = ["/dashboard", "/pricing", "/learning-paths", "/tests", "/syllabus", "/profile", "/materials"];
    if (!allowed.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`))) {
      return "/dashboard";
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/dashboard";
  }
}

export function getIntent(searchIntent?: string | null): "plus_trial" | "plus_pay" | null {
  const intent = searchIntent;
  return intent === "plus_trial" || intent === "plus_pay" ? intent : null;
}

export function saveIntent(intent: "plus_trial" | "plus_pay" | null) {
  if (typeof window === "undefined") return;
  if (intent) sessionStorage.setItem("jk_intent", intent);
  else sessionStorage.removeItem("jk_intent");
}

export function withAuthIntent(path: string, intent: "plus_trial" | "plus_pay" | null, next: string) {
  const params = new URLSearchParams();
  if (intent) params.set("intent", intent);
  params.set("next", safeNext(next));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export async function loadTrialEligibility(token: string): Promise<ClientEntitlement> {
  const response = await fetch("/api/me/entitlement", {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error || "Unable to check trial eligibility.");
  return body as ClientEntitlement;
}

export async function startTrialFlow(
  token: string,
  options: { autoStart?: boolean } = {}
): Promise<TrialFlowResult> {
  try {
    const entitlement = await loadTrialEligibility(token);
    if (entitlement.trial.active) return { outcome: "active", entitlement };
    switch (entitlement.trialEligibility) {
      case "needs_email_verification":
        return { outcome: "needs_verification" };
      case "used":
        return { outcome: "used" };
      case "already_plus":
        return { outcome: "already_plus" };
      case "disabled":
        return { outcome: "disabled" };
      case "eligible":
        break;
    }
    if (!options.autoStart) return { outcome: "confirm", entitlement };

    const response = await fetch("/api/trial/start", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const messages: Record<string, string> = {
        trial_used: "You have already used your free trial.",
        email_not_verified: "Please verify your email first.",
        rate_limited: "Too many attempts. Try again in a few minutes.",
        try_again: "Something went wrong. Please try again.",
        already_plus: "You already have Plus.",
        trial_disabled: "The trial is not available right now.",
        plan_unavailable: "The trial is not available right now.",
      };
      return { outcome: "error", message: messages[body?.code] || body?.error || "Unable to start your trial." };
    }
    return { outcome: "started" };
  } catch (err) {
    return {
      outcome: "error",
      message: err instanceof Error ? err.message : "Unable to start your trial.",
    };
  }
}
