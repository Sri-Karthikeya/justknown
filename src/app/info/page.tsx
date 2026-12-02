import type { Metadata } from "next";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { infoPages } from "@/db/schema";
import { OG_IMAGE } from "@/lib/seo";
import InfoListClient, { type InfoListItem } from "./InfoListClient";

export const revalidate = 300; // ISR: re-check DB every 5 minutes

const SITE_URL = "https://justknown.vercel.app";

export const metadata: Metadata = {
  title: "Info & Blog — Guides, Updates & ECET Notes | JustKnown",
  description:
    "Guides, exam notices, ECET updates and study tips from JustKnown — everything AP polytechnic students need to prepare for ECET 2027.",
  alternates: { canonical: `${SITE_URL}/info` },
  openGraph: {
    title: "JustKnown Info & Blog",
    description:
      "Guides, exam notices, ECET updates and study tips for AP polytechnic students.",
    url: `${SITE_URL}/info`,
    type: "website",
    siteName: "JustKnown",
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: "JustKnown ECET 2027 preparation platform" }],
  },
  robots: "index, follow",
};

async function getPublishedInfoItems(): Promise<InfoListItem[]> {
  let rows;
  try {
    rows = await db
      .select({
        id: infoPages.id,
        slug: infoPages.slug,
        title: infoPages.title,
        subtitle: infoPages.subtitle,
        category: infoPages.category,
        audience: infoPages.audience,
        summary: infoPages.summary,
        coverIcon: infoPages.coverIcon,
        accentColor: infoPages.accentColor,
        tags: infoPages.tags,
        minPlan: infoPages.minPlan,
        branchId: infoPages.branchId,
        readMinutes: infoPages.readMinutes,
        publishedAt: infoPages.publishedAt,
      })
      .from(infoPages)
      .where(and(eq(infoPages.isActive, true)))
      .orderBy(desc(infoPages.priority), desc(infoPages.publishedAt), desc(infoPages.id));
  } catch (err) {
    // A DB/schema-level error (e.g. a connection blip or column mismatch)
    // lands here. Without this catch, the error was unhandled and crashed
    // the whole /info page with a 500 for every visitor, logged in or not,
    // since this runs on the server before any client-side auth check.
    // Log it clearly (shows up in Vercel Runtime Logs / server console) and
    // fall back to an empty list so the page still renders.
    console.error("getPublishedInfoItems() — database query failed:", err);
    return [];
  }

  return rows.map((row) => ({
    ...row,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
  }));
}

export default async function InfoPage() {
  const items = await getPublishedInfoItems();

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${SITE_URL}/info#collection`,
    url: `${SITE_URL}/info`,
    name: "JustKnown Info & Blog",
    description:
      "Guides, exam notices, ECET updates and study tips for AP polytechnic students.",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    hasPart: items.slice(0, 30).map((item) => ({
      "@type": "BlogPosting",
      headline: item.title,
      url: `${SITE_URL}/info/${item.slug}`,
      datePublished: item.publishedAt || undefined,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <InfoListClient items={items} />
    </>
  );
}