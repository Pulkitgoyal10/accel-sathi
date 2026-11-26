"use client";
import { cn } from "@/lib/utils";
import { AlertTriangle } from "lucide-react";
import { Button } from "./Button";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = "Something went wrong.",
  message,
  onRetry,
  retryLabel = "Try again",
  className,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 py-16 text-center",
        className
      )}
      role="alert"
    >
      <AlertTriangle className="h-10 w-10 text-[var(--color-danger)]" />
      <p className="font-semibold text-sm text-[var(--color-ink)]">{title}</p>
      {message && <p className="text-xs text-[var(--color-muted)] max-w-xs">{message}</p>}
      {onRetry && (
        <Button variant="outline" size="sm" className="min-h-[44px]" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
