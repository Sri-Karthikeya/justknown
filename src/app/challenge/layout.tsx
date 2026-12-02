import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("ECET 2027 Challenge Mode", "Build a daily study streak and challenge other ECET 2027 aspirants with JustKnown practice rounds.", "/challenge", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
