import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("Daily ECET 2027 Test", "Take a fresh daily ECET 2027 test and track your preparation consistently across AP diploma subjects.", "/daily-test", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
