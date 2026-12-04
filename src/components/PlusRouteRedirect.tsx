"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";

export default function PlusRouteRedirect({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { effectivePlan, loading } = useAuth();
  const isPlus = effectivePlan === "plus";

  useEffect(() => {
    if (!loading && isPlus) router.replace("/dashboard");
  }, [loading, isPlus, router]);

  if (loading || isPlus) return null;
  return children;
}
