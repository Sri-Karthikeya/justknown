"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertCircle,
  BookOpen,
  ChevronRight,
  FileText,
  Lightbulb,
  Lock,
  Search,
  Zap,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { PLAN_LABELS, canAccessPlan, type PlanType } from "@/types";

type Tab = "all" | "notes" | "formulas" | "cheats" | "materials";

interface LibraryItem {
  id: number;
  kind: "note" | "formula" | "cheat" | "material";
  title: string;
  topic: string;
  meta: string;
  subjectName: string;
  minPlan: string;
  accessible?: boolean;
}

const TABS: { id: Tab; label: string; icon: typeof BookOpen }[] = [
  { id: "all", label: "All", icon: BookOpen },
  { id: "notes", label: "Notes", icon: BookOpen },
  { id: "formulas", label: "Formulas", icon: Zap },
  { id: "cheats", label: "Shortcuts", icon: Lightbulb },
  { id: "materials", label: "PDFs", icon: FileText },
];

const KIND_STYLE: Record<LibraryItem["kind"], { label: string; color: string; icon: typeof BookOpen }> = {
  note: { label: "Note", color: "text-blue-300 bg-blue-500/10 border-blue-500/20", icon: BookOpen },
  formula: { label: "Formula", color: "text-cyan-300 bg-cyan-500/10 border-cyan-500/20", icon: Zap },
  cheat: { label: "Shortcut", color: "text-amber-300 bg-amber-500/10 border-amber-500/20", icon: Lightbulb },
  material: { label: "PDF", color: "text-violet-300 bg-violet-500/10 border-violet-500/20", icon: FileText },
};

function normalizePlan(plan?: string | null): PlanType {
  return (plan && plan in PLAN_LABELS ? plan : "free") as PlanType;
}

export default function MaterialsPage() {
  const { userData, effectivePlan, getIdToken } = useAuth();
  const [tab, setTab] = useState<Tab>("all");
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");

  const branch = userData?.profile?.branch;

  useEffect(() => {
    if (!branch) return;

    let cancelled = false;
    setLoading(true);
    setError("");

    async function load() {
      const token = await getIdToken();
      if (!token) throw new Error("Login session not ready. Please refresh once.");

      const headers = { Authorization: `Bearer ${token}` };
      const params = `branch=${encodeURIComponent(branch!)}&plan=${encodeURIComponent(effectivePlan)}`;
      const [notesRes, formulasRes, cheatsRes, materialsRes] = await Promise.all([
        fetch(`/api/materials?${params}&type=note`, { headers, cache: "no-store" }),
        fetch(`/api/materials?${params}&type=formula`, { headers, cache: "no-store" }),
        fetch(`/api/materials?${params}&type=cheat`, { headers, cache: "no-store" }),
        fetch(`/api/materials?${params}&type=material`, { headers, cache: "no-store" }),
      ]);

      if (!notesRes.ok || !formulasRes.ok || !cheatsRes.ok || !materialsRes.ok) {
        throw new Error("Could not load study content right now.");
      }

      const [notesData, formulasData, cheatsData, materialsData] = await Promise.all([
        notesRes.json(),
        formulasRes.json(),
        cheatsRes.json(),
        materialsRes.json(),
      ]);

      if (cancelled) return;

      const nextItems: LibraryItem[] = [
        ...(notesData.items || []).map((note: any) => ({
          id: note.id,
          kind: "note" as const,
          title: note.title,
          topic: note.topic,
          meta: note.subjectName || note.noteType?.replace("_", " ") || "Theory",
          subjectName: note.subjectName || "General",
          minPlan: note.minPlan || "free",
          accessible: note.accessible,
        })),
        ...(formulasData.items || []).map((formula: any) => ({
          id: formula.id,
          kind: "formula" as const,
          title: formula.formulaName,
          topic: formula.topic,
          meta: formula.subjectName || "Formula",
          subjectName: formula.subjectName || "General",
          minPlan: formula.minPlan || "free",
          accessible: formula.accessible,
        })),
        ...(cheatsData.items || []).map((cheat: any) => ({
          id: cheat.id,
          kind: "cheat" as const,
          title: cheat.topic,
          topic: cheat.subjectName || cheat.importance || "Shortcut",
          meta: `${cheat.importance || "medium"} importance`,
          subjectName: cheat.subjectName || "General",
          minPlan: cheat.minPlan || "free",
          accessible: cheat.accessible,
        })),
        ...(materialsData.items || []).map((material: any) => ({
          id: material.id,
          kind: "material" as const,
          title: material.title,
          topic: material.subjectName || material.materialType?.replace("_", " ") || "PDF resource",
          meta: material.pages ? `${material.pages} pages` : "PDF resource",
          subjectName: material.subjectName || "General",
          minPlan: material.minPlan || "free",
          accessible: material.accessible,
        })),
      ];

      setItems(nextItems);
    }

    load()
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load study content.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [branch, effectivePlan, getIdToken]);

  const visibleSubjects = useMemo(() => {
    const tabItems = items.filter((item) =>
      tab === "all" ||
      (tab === "notes" && item.kind === "note") ||
      (tab === "formulas" && item.kind === "formula") ||
      (tab === "cheats" && item.kind === "cheat") ||
      (tab === "materials" && item.kind === "material")
    );
    return Array.from(new Set(tabItems.map((item) => item.subjectName).filter(Boolean))).sort();
  }, [items, tab]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const tabMatches =
        tab === "all" ||
        (tab === "notes" && item.kind === "note") ||
        (tab === "formulas" && item.kind === "formula") ||
        (tab === "cheats" && item.kind === "cheat") ||
        (tab === "materials" && item.kind === "material");

      const subjectMatches = subjectFilter === "all" || item.subjectName === subjectFilter;

      const searchMatches =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.meta.toLowerCase().includes(q) ||
        item.subjectName.toLowerCase().includes(q);

      return tabMatches && subjectMatches && searchMatches;
    });
  }, [items, search, subjectFilter, tab]);

  const canOpen = (item: LibraryItem) =>
    item.accessible ?? canAccessPlan(effectivePlan as PlanType, normalizePlan(item.minPlan));

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="font-heading text-2xl font-bold text-white">Study Materials</h1>
        <p className="mt-1 text-sm text-slate-500">
          {branch || "Select branch"} - notes, formulas, shortcuts and PDFs
        </p>
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search your library..."
            className="input-dark w-full pl-9"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(event) => setSubjectFilter(event.target.value)}
          className="input-dark w-full sm:w-56"
        >
          <option value="all">All Subjects</option>
          {visibleSubjects.map((subject) => (
            <option key={subject} value={subject}>
              {subject}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-6 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => {
                setTab(item.id);
                setSubjectFilter("all");
              }}
              className={`flex flex-shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                tab === item.id
                  ? "border-electric/40 bg-electric/15 text-white"
                  : "border-navy-700 bg-navy-900/70 text-slate-400 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-44 rounded-xl bg-navy-800 shimmer" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-navy-700 bg-navy-900/70 p-6 text-center text-sm text-slate-400">
          No content found for this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map((item, index) => {
            const style = KIND_STYLE[item.kind];
            const Icon = style.icon;
            const accessible = canOpen(item);
            const card = (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03 }}
                className={`flex min-h-44 flex-col rounded-xl border p-4 transition-colors ${
                  accessible
                    ? "border-navy-700/70 bg-navy-900/70 hover:border-electric/35"
                    : "border-amber-500/20 bg-amber-500/10"
                }`}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <span className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-bold ${style.color}`}>
                    <Icon className="h-3.5 w-3.5" />
                    {style.label}
                  </span>
                  {accessible ? (
                    <ChevronRight className="h-4 w-4 text-slate-600" />
                  ) : (
                    <Lock className="h-4 w-4 text-amber-300" />
                  )}
                </div>

                <h2 className="line-clamp-2 text-base font-bold leading-snug text-white">{item.title}</h2>
                <p className="mt-2 line-clamp-2 text-sm text-slate-500">{item.topic}</p>

                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                  <span className="truncate text-xs text-slate-600">
                    {item.subjectName} - {item.meta}
                  </span>
                  {!accessible && (
                    <span className="flex-shrink-0 text-xs font-semibold text-amber-300">
                      {PLAN_LABELS[normalizePlan(item.minPlan)]}
                    </span>
                  )}
                </div>
              </motion.div>
            );

            return accessible ? (
              <Link key={`${item.kind}-${item.id}`} href={`/materials/${item.kind}/${item.id}`} className="block">
                {card}
              </Link>
            ) : (
              <Link key={`${item.kind}-${item.id}`} href="/pricing" className="block">
                {card}
              </Link>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
