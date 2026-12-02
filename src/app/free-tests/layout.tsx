import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("Free ECET 2027 Practice Tests", "Start free ECET 2027 practice tests with branch-wise questions and instant performance feedback.", "/free-tests");
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
