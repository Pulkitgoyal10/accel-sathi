import { formatINR, formatNumber } from "@/lib/utils";
import { cn } from "@/lib/utils";

interface MoneyTextProps {
  amount: number;
  className?: string;
  suffix?: string;
  size?: "sm" | "md" | "lg" | "xl";
}

export function MoneyText({ amount, className, suffix, size = "md" }: MoneyTextProps) {
  return (
    <span
      className={cn(
        "font-semibold tabular-nums",
        size === "sm"  && "text-sm",
        size === "md"  && "text-base",
        size === "lg"  && "text-2xl",
        size === "xl"  && "text-4xl",
        className
      )}
    >
      {formatINR(amount)}
      {suffix && (
        <span className="ml-0.5 text-[0.6em] font-normal text-[var(--color-muted)]">
          {suffix}
        </span>
      )}
    </span>
  );
}

/** Plain number formatted en-IN (no currency symbol) */
export function NumberText({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn("tabular-nums", className)}>{formatNumber(n)}</span>
  );
}
