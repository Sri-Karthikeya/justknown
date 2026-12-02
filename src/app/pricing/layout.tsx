import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { pricingStructuredData } from "@/lib/structured-data";
import { getServerPlatformConfig } from "@/lib/platform-config-server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { pricing } = await getServerPlatformConfig();
  return pageMetadata("ECET 2027 Pricing Plans", `Choose Free, Plus, or Pro ECET 2027 preparation access. Plans start free, with Plus at ₹${pricing.plus}/year and Pro at ₹${pricing.pro}/year.`, "/pricing");
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { pricing } = await getServerPlatformConfig();
  return <>{children}<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pricingStructuredData(pricing)) }} /></>;
}
