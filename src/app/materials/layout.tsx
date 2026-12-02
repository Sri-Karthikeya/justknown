import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("ECET 2027 Study Materials", "Access ECET 2027 notes, formula sheets, cheat sheets, and revision materials for AP polytechnic branches.", "/materials", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
