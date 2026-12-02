import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("Log in to JustKnown", "Log in to continue your ECET 2027 preparation.", "/login", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
