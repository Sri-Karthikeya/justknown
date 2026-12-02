import type { ComponentPropsWithoutRef } from "react";

export default function BrandLogo({ className = "", ...props }: ComponentPropsWithoutRef<"span">) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl bg-ember/15 border border-ember/30 text-ember font-display font-bold leading-none ${className}`}
      {...props}
    >
      jk
    </span>
  );
}
