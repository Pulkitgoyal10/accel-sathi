"use client";
import { useLocale } from "@/context/LocaleContext";
import { Button } from "./Button";
import { cn } from "@/lib/utils";
import React from "react";
import Link from "next/link";

interface StickyCTAProps {
  children?: React.ReactNode;
  label?: string;
  href?: string;
  onClick?: () => void;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

export function StickyCTA({
  children,
  label,
  href,
  onClick,
  loading,
  disabled,
  className,
}: StickyCTAProps) {
  const { t } = useLocale();
  return (
    <div
      // Above the phone tab bar when it is showing.
      style={{ bottom: "var(--tabbar-h)" }}
      className={cn(
        "fixed bottom-0 inset-x-0 z-40 md:hidden",
        "bg-white border-t border-[var(--color-border)] px-4 pt-3",
        "pb-[max(1rem,calc(env(safe-area-inset-bottom)+1rem-var(--tabbar-h)))]",
        className
      )}
    >
      {href ? (
        <Link
          href={href}
          className="inline-flex items-center justify-center font-semibold text-base rounded-xl bg-[var(--color-brand)] text-white shadow-sm hover:opacity-95 active:opacity-90 w-full h-12 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand)] focus-visible:ring-offset-2"
        >
          {children ?? label ?? t("landing.cta")}
        </Link>
      ) : (
        <Button
          size="lg"
          onClick={onClick}
          loading={loading}
          disabled={disabled}
        >
          {children ?? label ?? t("landing.cta")}
        </Button>
      )}
    </div>
  );
}
