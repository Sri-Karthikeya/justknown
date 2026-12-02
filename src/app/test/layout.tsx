import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("ECET 2027 Test", "Take an ECET 2027 practice test on JustKnown.", "/test", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
