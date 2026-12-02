import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
export const metadata: Metadata = pageMetadata("Your JustKnown Profile", "Manage your JustKnown account and ECET 2027 preparation preferences.", "/profile", true);
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
