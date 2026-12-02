"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  Lightbulb,
  Lock,
  Zap,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import DashboardLayout from "@/components/layout/DashboardLayout";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuth } from "@/hooks/useAuth";
import { PLAN_LABELS, canAccessPlan, type PlanType } from "@/types";

type Kind = "note" | "formula" | "cheat" | "material";

interface ContentItem {
  id: number;
  kind: Kind;
  title: string;
  topic: string;
  content?: string | null;
  formulaText?: string | null;
  example?: string | null;
  fileUrl?: string | null;
  pages?: number | null;
  meta: string;
  subjectName?: string | null;
  minPlan: string;
  accessible?: boolean;
}

const KIND_META: Record<Kind, { label: string; icon: typeof BookOpen; apiType: string }> = {
  note: { label: "Notes", icon: BookOpen, apiType: "note" },
  formula: { label: "Formula", icon: Zap, apiType: "formula" },
  cheat: { label: "Shortcut", icon: Lightbulb, apiType: "cheat" },
  material: { label: "PDF Material", icon: FileText, apiType: "material" },
};

function normalizePlan(plan?: string | null): PlanType {
  return (plan && plan in PLAN_LABELS ? plan : "free") as PlanType;
}

function splitDocument(content: string) {
  const lines = content.split(/\r?\n/);
  const sections: { title?: string; body: string[] }[] = [];
  let current: { title?: string; body: string[] } = { body: [] };

  lines.forEach((line) => {
    const trimmed = line.trim();
    const heading = trimmed.endsWith(":") && trimmed.length < 72 && !trimmed.includes("|");

    if (heading) {
      if (current.title || current.body.some(Boolean)) sections.push(current);
      current = { title: trimmed.replace(/:$/, ""), body: [] };
      return;
    }

    current.body.push(line);
  });

  if (current.title || current.body.some(Boolean)) sections.push(current);
  return sections.length ? sections : [{ body: [content] }];
}

function DbTextDocument({ item }: { item: ContentItem }) {
  const body =
    item.kind === "formula"
      ? `${item.formulaText || ""}${item.example ? `\n\nExample:\n${item.example}` : ""}`
      : item.content || "";
  const sections = useMemo(() => splitDocument(body), [body]);

  return (
    <article className="min-h-[70vh] bg-slate-50 text-slate-950 shadow-2xl shadow-black/30">
      <header className="border-b border-slate-200 px-5 py-5 sm:px-8">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          <span>{item.subjectName || item.topic}</span>
          <span className="h-1 w-1 rounded-full bg-slate-300" />
          <span>{KIND_META[item.kind].label}</span>
        </div>
        <h1 className="mt-2 font-heading text-2xl font-bold text-slate-950 sm:text-3xl">
          {item.title}
        </h1>
        <p className="mt-2 text-sm text-slate-500">{item.topic}</p>
      </header>

      {item.kind === "formula" && item.formulaText && (
        <div className="px-5 pt-6 sm:px-8">
          <div className="rounded-lg bg-slate-950 px-4 py-4 font-mono text-base font-semibold leading-7 text-cyan-200">
            {item.formulaText}
          </div>
        </div>
      )}

      <div className="px-5 py-6 sm:px-8 sm:py-8">
        <div className="space-y-6">
          {sections.map((section, sectionIndex) => (
            <section key={`${section.title || "section"}-${sectionIndex}`} className="break-inside-avoid">
              {section.title && (
                <h2 className="mb-3 border-l-4 border-blue-500 pl-3 font-heading text-lg font-bold text-slate-900">
                  {section.title}
                </h2>
              )}
              <div className="space-y-2 text-[15px] leading-7 text-slate-700">
                {section.body.map((line, lineIndex) => {
                  const trimmed = line.trim();
                  if (!trimmed) return <div key={lineIndex} className="h-2" />;
                  if (item.kind === "formula" && trimmed === item.formulaText) return null;
                  if (/^\d+\.\s/.test(trimmed) || /^-\s/.test(trimmed)) {
                    return (
                      <p key={lineIndex} className="pl-4">
                        {trimmed}
                      </p>
                    );
                  }
                  if (trimmed.includes("|")) {
                    return (
                      <pre
                        key={lineIndex}
                        className="overflow-x-auto rounded bg-slate-950 px-3 py-2 font-mono text-xs leading-6 text-slate-100"
                      >
                        {trimmed}
                      </pre>
                    );
                  }
                  return <p key={lineIndex}>{trimmed}</p>;
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      <footer className="border-t border-slate-200 px-5 py-4 text-center text-xs font-bold uppercase tracking-[0.22em] text-slate-400 sm:px-8">
        JustKnown
      </footer>
    </article>
  );
}

function PdfDocument({ item }: { item: ContentItem }) {
  return (
    <>
      {/* ── MOBILE: immersive full-screen reader ───────────────────────
          Bleeds out of the page's default padding (edge-to-edge, only a
          hairline gap left), and floats a small glass toolbar over the
          PDF itself instead of pushing it down with a full header block —
          this is what actually buys back reading room on a phone. */}
      <div className="sm:hidden -mx-4 -mt-4 px-1">
        <div className="relative overflow-hidden rounded-2xl border border-white/10 shadow-2xl shadow-black/40">
          {/* Floating glass toolbar */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-1.5 p-2">
            <Link
              href="/materials"
              className="pointer-events-auto flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white shadow-lg backdrop-blur-md transition-transform active:scale-95"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="pointer-events-auto min-w-0 flex-1 rounded-full border border-white/15 bg-black/45 px-3 py-1.5 shadow-lg backdrop-blur-md">
              <p className="truncate text-[10px] font-semibold leading-tight text-white">
                {item.title}
              </p>
            </div>

            <div className="pointer-events-auto flex-shrink-0">
              <ThemeToggle />
            </div>

            {item.fileUrl && (
              <>
                <a
                  href={item.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pointer-events-auto flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white shadow-lg backdrop-blur-md transition-transform active:scale-95"
                  aria-label="Open in new tab"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={item.fileUrl}
                  download
                  className="pointer-events-auto flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-electric/40 bg-electric/30 text-white shadow-lg backdrop-blur-md transition-transform active:scale-95"
                  aria-label="Download"
                >
                  <Download className="h-3.5 w-3.5" />
                </a>
              </>
            )}
          </div>

          {item.fileUrl ? (
            <iframe
              title={item.title}
              src={item.fileUrl}
              className="h-[calc(100dvh-6rem)] w-full bg-white"
            />
          ) : (
            <div className="flex h-[50vh] items-center justify-center p-6 text-center text-sm text-slate-400">
              No PDF file is attached to this material.
            </div>
          )}
        </div>
      </div>

      {/* ── TABLET / DESKTOP: original card layout, unchanged ─────────── */}
      <div className="hidden overflow-hidden rounded-xl border border-navy-700 bg-navy-900/80 sm:block">
        <div className="flex flex-col gap-3 border-b border-navy-700 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-heading text-xl font-bold text-white">{item.title}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {item.topic}{item.pages ? ` - ${item.pages} pages` : ""}
            </p>
          </div>
          {item.fileUrl && (
            <div className="flex gap-2">
              <a href={item.fileUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost flex items-center gap-2 px-3 py-2 text-xs">
                <ExternalLink className="h-4 w-4" />
                Open
              </a>
              <a href={item.fileUrl} download className="btn-primary flex items-center gap-2 px-3 py-2 text-xs">
                <Download className="h-4 w-4" />
                Download
              </a>
            </div>
          )}
        </div>
        {item.fileUrl ? (
          <iframe title={item.title} src={item.fileUrl} className="h-[72vh] w-full bg-white" />
        ) : (
          <div className="p-6 text-sm text-slate-400">No PDF file is attached to this material.</div>
        )}
      </div>
    </>
  );
}

export default function MaterialReaderPage() {
  const params = useParams<{ kind: string; id: string }>();
  const { userData, effectivePlan, getIdToken } = useAuth();
  const [item, setItem] = useState<ContentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const kind = params.kind as Kind;
  const id = Number(params.id);
  const branch = userData?.profile?.branch;
  const meta = KIND_META[kind];

  useEffect(() => {
    if (!branch || !meta || !id) return;

    let cancelled = false;
    setLoading(true);
    setError("");

    async function load() {
      const token = await getIdToken();
      if (!token) throw new Error("Login session not ready. Please refresh once.");

      const query = `branch=${encodeURIComponent(branch!)}&plan=${encodeURIComponent(effectivePlan)}&type=${meta.apiType}`;
      const res = await fetch(`/api/materials?${query}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      if (!res.ok) throw new Error("Could not load this content.");
      const data = await res.json();
      const row = (data.items || []).find((entry: any) => Number(entry.id) === id);
      if (!row) throw new Error("This item was not found for your branch.");

      const mapped: ContentItem =
        kind === "note"
          ? {
              id: row.id,
              kind,
              title: row.title,
              topic: row.topic,
              content: row.content,
              subjectName: row.subjectName,
              meta: row.noteType?.replace("_", " ") || "Theory",
              minPlan: row.minPlan || "free",
              accessible: row.accessible,
            }
          : kind === "formula"
            ? {
                id: row.id,
                kind,
                title: row.formulaName,
                topic: row.topic,
                formulaText: row.formulaText,
                example: row.example,
                subjectName: row.subjectName,
                meta: "Formula",
                minPlan: row.minPlan || "free",
                accessible: row.accessible,
              }
            : kind === "cheat"
              ? {
                  id: row.id,
                  kind,
                  title: row.topic,
                  topic: row.subjectName || row.importance || "Shortcut",
                  content: row.pointText,
                  subjectName: row.subjectName,
                  meta: `${row.importance || "medium"} importance`,
                  minPlan: row.minPlan || "free",
                  accessible: row.accessible,
                }
              : {
                  id: row.id,
                  kind,
                  title: row.title,
                  topic: row.subjectName || row.materialType?.replace("_", " ") || "PDF resource",
                  fileUrl: row.fileUrl,
                  pages: row.pages,
                  subjectName: row.subjectName,
                  meta: row.materialType || "PDF",
                  minPlan: row.minPlan || "free",
                  accessible: row.accessible,
                };

      if (!cancelled) setItem(mapped);
    }

    load()
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load this content.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [branch, effectivePlan, getIdToken, id, kind, meta]);

  const accessible =
    item && (item.accessible ?? canAccessPlan(effectivePlan as PlanType, normalizePlan(item.minPlan)));

  // The PDF reader gets its own full-bleed, floating-toolbar layout on
  // mobile (see PdfDocument) — it deliberately skips the shared
  // back/logo header block below, since that header is what was eating
  // into the reading area on small screens.
  const showPdfDocument =
    !!meta && !error && !loading && !!item && !!accessible && item.kind === "material";

  return (
    <DashboardLayout>
      {showPdfDocument && item ? (
        <PdfDocument item={item} />
      ) : (
        <div className="mx-auto max-w-4xl">
          <div className="mb-4 flex items-center justify-between gap-3">
            <Link href="/materials" className="btn-ghost flex items-center gap-2 px-3 py-2 text-sm">
              <ArrowLeft className="h-4 w-4" />
              Back
            </Link>
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <BrandLogo className="h-5 w-5" />
              JustKnown
            </div>
          </div>

          {!meta ? (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-200">
              Unsupported content type.
            </div>
          ) : error ? (
            <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          ) : loading ? (
            <div className="h-[70vh] rounded-xl bg-navy-800 shimmer" />
          ) : item && accessible ? (
            <DbTextDocument item={item} />
          ) : item ? (
            <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/10 p-6 text-center">
              <Lock className="mb-3 h-8 w-8 text-amber-300" />
              <h1 className="font-heading text-xl font-bold text-white">Locked content</h1>
              <p className="mt-2 max-w-md text-sm text-amber-100/80">
                Upgrade to {PLAN_LABELS[normalizePlan(item.minPlan)]} to open this JustKnown page.
              </p>
              <Link href="/pricing" className="btn-primary mt-5 px-5 py-2 text-sm">
                Upgrade
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </DashboardLayout>
  );
}