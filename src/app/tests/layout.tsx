import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("ECET 2027 Mock Tests & PYQs", "Practice ECET 2027 mock tests, previous year questions, daily tests, and branch-wise exams for AP polytechnic students.", "/tests", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
