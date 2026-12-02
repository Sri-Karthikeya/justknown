import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("ECET 2027 Leaderboard", "See live JustKnown rankings and compete with AP ECET 2027 students across engineering branches.", "/leaderboard", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
