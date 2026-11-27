import { cn } from "@/lib/utils";

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={cn(
        "motion-shimmer rounded-md",
        className
      )}
      aria-hidden="true"
    />
  );
}
