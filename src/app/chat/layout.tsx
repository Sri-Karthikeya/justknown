import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("AI Doubt Solving for ECET 2027", "Get step-by-step explanations and personalized help for ECET 2027 questions with JustKnown AI Chat.", "/chat", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
