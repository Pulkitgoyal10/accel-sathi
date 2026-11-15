import { cn } from "@/lib/utils";
import { PackageOpen } from "lucide-react";

interface EmptyStateProps {
  title?: string;
  description?: string;
  className?: string;
}

export function EmptyState({
  title = "No data yet.",
  description,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 py-16 text-center text-[var(--color-muted)]",
        className
      )}
      role="status"
    >
      <PackageOpen className="h-10 w-10 opacity-40" />
      <p className="font-semibold text-sm">{title}</p>
      {description && <p className="text-xs max-w-xs">{description}</p>}
    </div>
  );
}
