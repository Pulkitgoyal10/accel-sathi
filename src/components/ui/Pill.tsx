import { cn } from "@/lib/utils";

export type PillVariant =
  | "valid"
  | "incomplete"
  | "needs_confirmation"
  | "failed"
  | "human_review"
  | "simulated";

const PILL_STYLES: Record<PillVariant, string> = {
  valid:             "bg-[#E6F4EF] text-[#0d6347] font-semibold",
  incomplete:        "bg-[var(--color-brand-tint)] text-[#9B001D] font-medium",
  needs_confirmation:"bg-[#FEF3C7] text-[var(--color-warning)]",
  failed:            "bg-[#FDECEA] text-[var(--color-danger)]",
  human_review:      "bg-[#EDE9FE] text-[#5B21B6]",
  simulated:         "bg-[var(--color-border)] text-[var(--color-muted)]",
};

const PILL_LABELS: Record<PillVariant, string> = {
  valid:             "Valid",
  incomplete:        "Incomplete",
  needs_confirmation:"Needs confirmation",
  failed:            "Failed",
  human_review:      "Human review",
  simulated:         "Simulated",
};

interface PillProps {
  variant: PillVariant;
  label?: string;
  children?: React.ReactNode;
  className?: string;
}

export function Pill({ variant, label, children, className }: PillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium leading-5",
        PILL_STYLES[variant],
        className
      )}
    >
      {children ?? label ?? PILL_LABELS[variant]}
    </span>
  );
}
