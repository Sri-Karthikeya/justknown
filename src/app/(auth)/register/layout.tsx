import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("Create your JustKnown account", "Start preparing for ECET 2027 with free tests, PYQs, and study tools.", "/register", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
