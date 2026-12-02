"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpenText,
  Clock,
  FileQuestion,
  GraduationCap,
  Info,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { PLAN_LABELS, canAccessPlan, type PlanType } from "@/types";
import DashboardLayout from "@/components/layout/DashboardLayout";

export interface InfoListItem {
  id: number;
  slug: string;
  title: string;
  subtitle?: string | null;
  category?: string | null;
  audience?: string | null;
  summary: string;
  coverIcon?: string | null;
  accentColor?: string | null;
  tags?: string[] | null;
  minPlan?: string | null;
  branchId?: string | null;
  readMinutes?: number | null;
  publishedAt?: string | null;
}

const ICONS = {
  info: Info,
  guide: BookOpenText,
  exam: GraduationCap,
  rules: ShieldCheck,
  faq: FileQuestion,
  update: Sparkles,
};

const ACCENTS: Record<string, string> = {
  blue: "border-blue-500/25 bg-blue-500/10 text-blue-200",
  cyan: "border-cyan-500/25 bg-cyan-500/10 text-cyan-200",
  green: "border-emerald-500/25 bg-emerald-500/10 text-emerald-200",
  amber: "border-amber-500/25 bg-amber-500/10 text-amber-200",
  violet: "border-violet-500/25 bg-violet-500/10 text-violet-200",
  rose: "border-rose-500/25 bg-rose-500/10 text-rose-200",
};

function normalizePlan(plan?: string | null): PlanType {
  return (plan && plan in PLAN_LABELS ? plan : "free") as PlanType;
}

function iconFor(name?: string | null) {
  return ICONS[(name || "info") as keyof typeof ICONS] || Info;
}

export default function InfoListClient({ items }: { items: InfoListItem[] }) {
  const { user, loading, userData, effectivePlan } = useAuth();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  const userBranch = userData?.profile?.branch;

  // Branch-restricted posts stay in the server-rendered HTML (good for SEO/crawling),
  // but are hidden from a signed-in student browsing a different branch.
  const visibleItems = useMemo(
    () => items.filter((item) => !item.branchId || item.branchId === userBranch),
    [items, userBranch]
  );

  const categories = useMemo(
    () => Array.from(new Set(visibleItems.map((item) => item.category || "general"))).sort(),
    [visibleItems]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleItems.filter((item) => {
      const categoryMatches = category === "all" || (item.category || "general") === category;
      const haystack = [
        item.title,
        item.subtitle,
        item.summary,
        item.category,
        item.audience,
        ...(item.tags || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return categoryMatches && (!q || haystack.includes(q));
    });
  }, [category, visibleItems, search]);

  // While auth is still resolving we don't yet know whether to render the
  // sidebar (logged-in) or the plain public layout (guest) — show a quick
  // spinner rather than flashing one layout then swapping to the other.
  if (loading) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-electric/30 border-t-electric rounded-full animate-spin" />
      </div>
    );
  }

  const content = (
    <>
        <div className="mb-6">
          <h1 className="font-heading text-2xl font-bold text-white">Info Center</h1>
          <p className="mt-1 text-sm text-slate-500">
            Clean guides, notices and important pages for every JustKnown student.
          </p>
        </div>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search info pages..."
              className="input-dark w-full pl-9"
            />
          </div>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="input-dark w-full sm:w-56"
          >
            <option value="all">All Categories</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        {filteredItems.length === 0 ? (
          <div className="rounded-xl border border-navy-700 bg-navy-900/70 p-6 text-center text-sm text-slate-400">
            No info pages found for this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredItems.map((item, index) => {
              const Icon = iconFor(item.coverIcon);
              const accent = ACCENTS[item.accentColor || "blue"] || ACCENTS.blue;
              const accessible = canAccessPlan(
                effectivePlan as PlanType,
                normalizePlan(item.minPlan)
              );
              const card = (
                <motion.article
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.03 }}
                  className={`flex min-h-48 flex-col rounded-xl border p-4 transition-colors ${
                    accessible
                      ? "info-list-card border-navy-700/70 bg-navy-900/70 hover:border-electric/35"
                      : "border-amber-500/20 bg-amber-500/10"
                  }`}
                >
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${accent}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    {accessible ? (
                      <ArrowRight className="h-4 w-4 text-slate-600" />
                    ) : (
                      <Lock className="h-4 w-4 text-amber-300" />
                    )}
                  </div>

                  <div className="mb-2 flex flex-wrap gap-2">
                    <span className="rounded border border-navy-700 bg-navy-800 px-2 py-1 text-[11px] font-bold uppercase text-slate-400">
                      {item.category || "general"}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded border border-navy-700 bg-navy-800 px-2 py-1 text-[11px] font-bold text-slate-400">
                      <Clock className="h-3 w-3" />
                      {item.readMinutes || 3} min
                    </span>
                  </div>

                  <h2 className="line-clamp-2 text-base font-bold leading-snug text-white">{item.title}</h2>
                  {item.subtitle && <p className="mt-1 line-clamp-1 text-xs text-slate-500">{item.subtitle}</p>}
                  <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-400">{item.summary}</p>

                  <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                    <span className="truncate text-xs text-slate-600">{item.audience || "students"}</span>
                    {!accessible && (
                      <span className="flex-shrink-0 text-xs font-semibold text-amber-300">
                        {PLAN_LABELS[normalizePlan(item.minPlan)]}
                      </span>
                    )}
                  </div>
                </motion.article>
              );

              return accessible ? (
                <Link key={item.id} href={`/info/${item.slug}`} className="block">
                  {card}
                </Link>
              ) : (
                <Link key={item.id} href="/pricing" className="block">
                  {card}
                </Link>
              );
            })}
          </div>
        )}
    </>
  );

  // Logged-in users get the desktop sidebar / mobile dock (DashboardLayout).
  // Guests get the normal public page chrome — the global top Navbar (and
  // Footer) already render around this in the root layout, so we just need
  // a plain content wrapper here, matching every other public page.
  if (user) {
    return <DashboardLayout>{content}</DashboardLayout>;
  }

  return (
    <div className="min-h-screen bg-navy-950 bg-grid px-4 py-8">
      <div className="max-w-6xl mx-auto">{content}</div>
    </div>
  );
}
