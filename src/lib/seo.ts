import type { Metadata } from "next";

export const SITE_URL = "https://justknown.vercel.app";
export const OG_IMAGE = `${SITE_URL}/og-image.svg`;

export function pageMetadata(title: string, description: string, path: string, noindex = false): Metadata {
  const url = `${SITE_URL}${path}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", siteName: "JustKnown", locale: "en_IN", images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: "JustKnown ECET 2027 preparation platform" }] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE] },
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
  };
}
