import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("ECET 2027 Notes", "Read concise ECET 2027 revision notes for AP polytechnic engineering subjects.", "/notes", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
