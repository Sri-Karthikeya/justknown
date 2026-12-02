"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Lock, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { PLAN_LABELS, canAccessPlan, type PlanType } from "@/types";
import { renderMarkdown } from "@/lib/markdown";

function normalizePlan(plan?: string | null): PlanType {
  return (plan && plan in PLAN_LABELS ? plan : "free") as PlanType;
}

export default function PremiumInfoGate({
  slug,
  minPlan,
  teaser,
}: {
  slug: string;
  minPlan: string;
  teaser: string;
}) {
  const { user, userData, effectivePlan, loading: authLoading } = useAuth();
  const [html, setHtml] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");

  const required = normalizePlan(minPlan);
  const accessible = !authLoading && canAccessPlan(effectivePlan as PlanType, required);

  useEffect(() => {
    if (!accessible) return;
    let cancelled = false;
    setFetching(true);
    setError("");

    const params = new URLSearchParams({ slug });
    if (userData?.profile?.branch) params.set("branch", userData.profile.branch);

    const loadInfo = async () => {
      try {
        const token = user ? await user.getIdToken() : null;
        const res = await fetch(`/api/info?${params}`, {
          cache: "no-store",
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (!res.ok) throw new Error("Could not load this info page.");
        const data = await res.json();
        if (!cancelled) setHtml(renderMarkdown(data.item?.content || ""));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load content.");
      } finally {
        if (!cancelled) setFetching(false);
      }
    };
    void loadInfo();

    return () => {
      cancelled = true;
    };
  }, [accessible, effectivePlan, slug, user, userData?.profile?.branch]);

  if (authLoading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Checking your plan...
      </div>
    );
  }

  if (!accessible) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-amber-200 bg-amber-50 px-6 py-10 text-center">
        <Lock className="mb-3 h-8 w-8 text-amber-500" />
        <h2 className="font-heading text-lg font-bold text-slate-950">Locked info page</h2>
        <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">{teaser}</p>
        <p className="mt-2 text-sm font-medium text-amber-700">
          Upgrade to {PLAN_LABELS[required]} to read the full page.
        </p>
        <Link href="/pricing" className="btn-primary mt-5 px-5 py-2 text-sm">
          Upgrade
        </Link>
      </div>
    );
  }

  if (fetching || html === null) {
    return <div className="h-64 animate-pulse rounded-lg bg-slate-200/70" />;
  }

  if (error) {
    return <p className="text-sm text-red-600">{error}</p>;
  }

  return <div className="jk-article" dangerouslySetInnerHTML={{ __html: html }} />;
}
