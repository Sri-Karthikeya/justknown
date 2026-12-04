import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Plus Learning Paths | JustKnown",
  robots: { index: false, follow: false },
};

export default function LearningPathsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
