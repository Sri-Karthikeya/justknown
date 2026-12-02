import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("Your JustKnown Dashboard", "Track your ECET 2027 preparation progress, tests, streaks, and performance.", "/dashboard", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
