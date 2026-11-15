import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ArrowLeft, Home, Compass } from "lucide-react";

export const metadata: Metadata = {
  title: "Page Not Found · 404",
};

export default function NotFound() {
  return (
    <div className="container py-16 max-w-lg mx-auto text-center space-y-6 animate-fade-in">
      <Card className="p-8 space-y-5 shadow-sm border-[var(--color-border)]">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--color-brand-tint)] text-[#9B001D] flex items-center justify-center font-bold text-2xl">
          <Compass className="w-7 h-7 text-[var(--color-brand)]" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-[var(--color-ink)]">
            Page Not Found · 404
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            The page you are looking for does not exist or has moved. Accel Sathi operates with zero stored personal records.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Button asChild variant="primary" className="w-full min-h-[44px]">
            <Link href="/" className="flex items-center justify-center gap-2">
              <Home className="w-4 h-4" />
              <span>Return Home</span>
            </Link>
          </Button>

          <Button asChild variant="outline" className="w-full min-h-[44px]">
            <Link href="/journey" className="flex items-center justify-center gap-2">
              <ArrowLeft className="w-4 h-4" />
              <span>Open Journey</span>
            </Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
