"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log safe error without PII
    console.error("Client Error Boundary caught error");
  }, [error]);

  return (
    <div className="container py-16 max-w-lg mx-auto text-center space-y-6 animate-fade-in">
      <Card className="p-8 space-y-5 shadow-sm border-[var(--color-border)]">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 text-amber-800 flex items-center justify-center font-bold text-2xl">
          <AlertTriangle className="w-7 h-7 text-amber-600" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-[var(--color-ink)]">
            Something Went Wrong
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            An unexpected error occurred. In accordance with our zero-storage principle, no personal details or stack traces are stored or transmitted.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Button
            variant="primary"
            onClick={() => reset()}
            className="w-full min-h-[44px] flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </Button>

          <Button asChild variant="outline" className="w-full min-h-[44px]">
            <Link href="/" className="flex items-center justify-center gap-2">
              <Home className="w-4 h-4" />
              <span>Return Home</span>
            </Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
