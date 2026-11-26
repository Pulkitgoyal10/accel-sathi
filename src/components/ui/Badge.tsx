/** shadcn/ui Badge with the Sathi theme tokens. Status pills stay in Pill.tsx. */
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", {
  variants: {
    variant: {
      success: "bg-[#E6F4EF] text-[#0d6347]",
      warning: "bg-[#FEF3C7] text-[var(--color-warning)]",
      brand: "bg-[var(--color-brand-tint)] text-[#9B001D]",
      neutral: "bg-[var(--color-bg)] text-[var(--color-muted)]",
      count: "min-w-5 justify-center bg-[var(--color-brand)] text-white",
    },
  },
  defaultVariants: { variant: "neutral" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
