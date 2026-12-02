import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowLeft, Clock, Link as LinkIcon, ExternalLink } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { db } from "@/lib/db";
import { infoPages } from "@/db/schema";
import { renderMarkdown, markdownToExcerpt } from "@/lib/markdown";
import PremiumInfoGate from "./PremiumInfoGate";

export const revalidate = 300; // ISR: re-check DB every 5 minutes

const SITE_URL = "https://justknown.vercel.app";

interface InfoBlock {
  type?: string;
  text?: string;
  items?: string[];
  href?: string;
  label?: string;
}

interface InfoLink {
  label: string;
  url: string;
  note?: string | null;
}

function safeExternalUrl(url: string) {
  return /^https?:\/\//i.test(url) ? url : "";
}

function renderLinkedText(text: unknown) {
  const safeText = typeof text === "string" ? text : text == null ? "" : String(text);
  const parts = safeText.split(/(https?:\/\/[^\s)]+)/g);
  return parts.map((part, index) => {
    const href = safeExternalUrl(part);
    if (!href) return <Fragment key={index}>{part}</Fragment>;
    return (
      <a
        key={index}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-blue-600 underline decoration-blue-300 underline-offset-4"
      >
        {part}
      </a>
    );
  });
}

async function getInfoBySlug(slug: string) {
  let rows;
  try {
    rows = await db.select().from(infoPages).where(eq(infoPages.slug, slug)).limit(1);
  } catch (err) {
    // A real DB/schema-level error (e.g. a column mismatch) lands here.
    // Logging it clearly is what actually shows up in Vercel's Runtime Logs.
    console.error(`getInfoBySlug("${slug}") — database query failed:`, err);
    return null;
  }
  const item = rows[0];
  if (!item || !item.isActive) return null;

  // Defensively normalize fields that older rows (created before these
  // columns existed, or via a different code path) may have stored as NULL
  // even though newer rows always have a value.
  return {
    ...item,
    category: item.category || "general",
    audience: item.audience || "students",
    coverIcon: item.coverIcon || "info",
    accentColor: item.accentColor || "blue",
    minPlan: item.minPlan || "free",
    readMinutes: item.readMinutes ?? 3,
    tags: item.tags || [],
    content: item.content || "",
    summary: item.summary || item.subtitle || item.title,
  };
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const item = await getInfoBySlug(params.slug);
  if (!item) return { title: "Info page not found | JustKnown" };

  const description =
    item.subtitle || item.summary || markdownToExcerpt(item.content || "") || "JustKnown info page.";
  const url = `${SITE_URL}/info/${item.slug}`;

  return {
    title: `${item.title} | JustKnown`,
    description,
    keywords: (item.tags || []).join(", ") || undefined,
    alternates: { canonical: url },
    openGraph: {
      title: item.title,
      description,
      url,
      type: "article",
      siteName: "JustKnown",
      publishedTime: item.publishedAt ? item.publishedAt.toISOString() : undefined,
      modifiedTime: item.updatedAt ? item.updatedAt.toISOString() : undefined,
      tags: item.tags || undefined,
    },
    robots: "index, follow",
  };
}

export default async function InfoReaderPage({ params }: { params: { slug: string } }) {
  const item = await getInfoBySlug(params.slug);
  if (!item) notFound();

  const isFreePost = (item.minPlan || "free") === "free";
  const url = `${SITE_URL}/info/${item.slug}`;
  const description = item.subtitle || item.summary || markdownToExcerpt(item.content || "");

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${url}#article`,
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        headline: item.title,
        description,
        url,
        datePublished: item.publishedAt ? item.publishedAt.toISOString() : undefined,
        dateModified: item.updatedAt ? item.updatedAt.toISOString() : item.publishedAt?.toISOString(),
        articleSection: item.category || "General",
        keywords: (item.tags || []).join(", ") || undefined,
        author: { "@id": `${SITE_URL}/#organization` },
        publisher: { "@id": `${SITE_URL}/#organization` },
        isAccessibleForFree: isFreePost,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Info", item: `${SITE_URL}/info` },
          { "@type": "ListItem", position: 3, name: item.title, item: url },
        ],
      },
    ],
  };

  const structuredBlocks = Array.isArray(item.contentJson)
    ? (item.contentJson as InfoBlock[]).filter((b) => b && typeof b === "object")
    : [];
  const hasStructuredBlocks = structuredBlocks.length > 0;
  const usefulLinks = Array.isArray(item.links)
    ? (item.links as InfoLink[]).filter((l) => l && typeof l === "object" && typeof l.url === "string")
    : [];

  let renderedMarkdown = "";
  if (!hasStructuredBlocks && isFreePost) {
    try {
      renderedMarkdown = renderMarkdown(item.content || "");
    } catch (err) {
      console.error(`Markdown render failed for slug "${item.slug}":`, err);
      renderedMarkdown = `<p>${item.summary || "This page's content could not be displayed."}</p>`;
    }
  }

  return (
    <main className="min-h-screen bg-navy-950 bg-grid px-4 py-6 sm:px-6 lg:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="mx-auto max-w-4xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Link href="/info" className="btn-ghost flex items-center gap-2 px-3 py-2 text-sm">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <BrandLogo className="h-5 w-5" />
            JustKnown
          </div>
        </div>

        <article className="overflow-hidden rounded-sm bg-slate-50 text-slate-950 shadow-2xl shadow-black/30">
          <header className="border-b border-slate-200 px-5 py-6 sm:px-9 sm:py-8">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              <span>{item.category || "general"}</span>
              <span className="h-1 w-1 rounded-full bg-slate-300" />
              <span>{item.audience || "students"}</span>
              <span className="h-1 w-1 rounded-full bg-slate-300" />
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {item.readMinutes || 3} min read
              </span>
            </div>
            <h1 className="mt-3 font-heading text-2xl font-bold leading-tight text-slate-950 sm:text-4xl">
              {item.title}
            </h1>
            {item.subtitle && <p className="mt-3 text-base leading-7 text-slate-600">{item.subtitle}</p>}
            <p className="mt-4 border-l-4 border-blue-500 pl-4 text-sm font-medium leading-7 text-slate-700">
              {item.summary}
            </p>
          </header>

          <div className="px-5 py-7 sm:px-9 sm:py-9">
            {hasStructuredBlocks ? (
              <div className="space-y-6">
                {structuredBlocks.map((block, index) => {
                  const type = block.type || "paragraph";
                  if (type === "heading") {
                    return (
                      <h2 key={index} className="pt-2 font-heading text-xl font-bold text-slate-950">
                        {block.text}
                      </h2>
                    );
                  }
                  if (type === "subheading") {
                    return (
                      <h3 key={index} className="font-heading text-lg font-bold text-slate-900">
                        {block.text}
                      </h3>
                    );
                  }
                  if (type === "list") {
                    return (
                      <ul key={index} className="space-y-2 pl-5 text-[15px] leading-7 text-slate-700">
                        {(Array.isArray(block.items) ? block.items : []).map((itemText, itemIndex) => (
                          <li key={itemIndex} className="list-disc pl-1">
                            {renderLinkedText(itemText)}
                          </li>
                        ))}
                      </ul>
                    );
                  }
                  if (type === "numbered") {
                    return (
                      <ol key={index} className="space-y-2 pl-5 text-[15px] leading-7 text-slate-700">
                        {(Array.isArray(block.items) ? block.items : []).map((itemText, itemIndex) => (
                          <li key={itemIndex} className="list-decimal pl-1">
                            {renderLinkedText(itemText)}
                          </li>
                        ))}
                      </ol>
                    );
                  }
                  if (type === "callout") {
                    return (
                      <div
                        key={index}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm leading-7 text-blue-950"
                      >
                        {renderLinkedText(block.text || "")}
                      </div>
                    );
                  }
                  if (type === "quote") {
                    return (
                      <blockquote
                        key={index}
                        className="border-l-4 border-slate-300 pl-4 text-[15px] italic leading-7 text-slate-600"
                      >
                        {renderLinkedText(block.text || "")}
                      </blockquote>
                    );
                  }
                  if (type === "link") {
                    const href = safeExternalUrl(block.href || "");
                    if (!href) return null;
                    return (
                      <a
                        key={index}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-full items-center gap-2 rounded-lg border border-blue-200 bg-white px-4 py-3 text-sm font-bold text-blue-700 shadow-sm"
                      >
                        <ExternalLink className="h-4 w-4 flex-shrink-0" />
                        <span className="truncate">{block.label || href}</span>
                      </a>
                    );
                  }
                  return (
                    <p key={index} className="text-[15px] leading-8 text-slate-700">
                      {renderLinkedText(block.text || "")}
                    </p>
                  );
                })}
              </div>
            ) : isFreePost ? (
              // Fully server-rendered Markdown — real HTML in the initial response, so Google indexes it.
              <div
                className="jk-article"
                dangerouslySetInnerHTML={{ __html: renderedMarkdown }}
              />
            ) : (
              // Premium post: only the teaser ships in the HTML. Full content is fetched
              // client-side, and only after the visitor's plan is verified.
              <PremiumInfoGate slug={item.slug} minPlan={item.minPlan || "free"} teaser={item.summary} />
            )}

            {usefulLinks.length > 0 && (
              <section className="mt-10 border-t border-slate-200 pt-6">
                <h2 className="mb-4 flex items-center gap-2 font-heading text-lg font-bold text-slate-950">
                  <LinkIcon className="h-5 w-5 text-blue-600" />
                  Useful Links
                </h2>
                <div className="grid gap-3">
                  {usefulLinks.map((link, index) => {
                    const href = safeExternalUrl(link.url);
                    if (!href) return null;
                    return (
                      <a
                        key={`${href}-${index}`}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm transition-colors hover:border-blue-300"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate text-sm font-bold text-slate-950">{link.label}</span>
                          <ExternalLink className="h-4 w-4 flex-shrink-0 text-blue-600" />
                        </div>
                        {link.note && <p className="mt-1 text-xs leading-5 text-slate-500">{link.note}</p>}
                      </a>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          <footer className="border-t border-slate-200 px-5 py-4 text-center text-xs font-bold uppercase tracking-[0.22em] text-slate-400 sm:px-9">
            JustKnown
          </footer>
        </article>
      </div>
    </main>
  );
}