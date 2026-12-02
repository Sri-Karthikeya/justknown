import type { MetadataRoute } from "next";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { infoPages } from "@/db/schema";

const SITE_URL = "https://justknown.vercel.app";

// Static pages — same list that used to live in public/sitemap.xml.
// Add a line here when you ship a new top-level page (not an /info/* post,
// those come from the database automatically below).
const STATIC_PAGES: { path: string; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]; priority: number }[] = [
  { path: "/", changeFrequency: "weekly", priority: 1.0 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.9 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.5 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.5 },
  { path: "/free-tests", changeFrequency: "weekly", priority: 0.7 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = STATIC_PAGES.map((page) => ({
    url: `${SITE_URL}${page.path}`,
    lastModified: new Date(),
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));

  const infoEntries: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/info`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
  ];

  try {
    const rows = await db
      .select({
        slug: infoPages.slug,
        updatedAt: infoPages.updatedAt,
        publishedAt: infoPages.publishedAt,
        minPlan: infoPages.minPlan,
      })
      .from(infoPages)
      .where(and(eq(infoPages.isActive, true)))
      .orderBy(desc(infoPages.publishedAt));

    for (const row of rows) {
      // Premium articles render only a teaser for anonymous visitors.
      if ((row.minPlan || "free") !== "free") continue;
      infoEntries.push({
        url: `${SITE_URL}/info/${row.slug}`,
        lastModified: row.updatedAt || row.publishedAt || new Date(),
        changeFrequency: "weekly",
        // Free posts are the ones Google can fully read — nudge them slightly higher.
        priority: (row.minPlan || "free") === "free" ? 0.7 : 0.5,
      });
    }
  } catch (err) {
    // If the DB is briefly unreachable, still ship the static sitemap instead of a 500.
    console.error("sitemap: failed to load info pages", err);
  }

  return [...staticEntries, ...infoEntries];
}
