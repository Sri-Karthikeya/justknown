import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("ECET 2027 WAR MODE", "Compete in timed ECET 2027 mock battles, improve your speed, and climb the JustKnown rankings.", "/war-mode", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
