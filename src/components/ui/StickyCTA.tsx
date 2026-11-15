"use client";
import { useLocale } from "@/context/LocaleContext";
import { Button } from "./Button";
import { cn } from "@/lib/utils";
import React from "react";

interface StickyCTAProps {
  children?: React.ReactNode;
  label?: string;
  onClick?: () => void;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

export function StickyCTA({
  children,
  label,
  onClick,
  loading,
  disabled,
  className,
}: StickyCTAProps) {
  const { t } = useLocale();
  return (
    <div
      className={cn(
        "fixed bottom-0 inset-x-0 z-40 md:hidden",
        "bg-white border-t border-[var(--color-border)] px-4 pt-3",
        "pb-[calc(1rem+env(safe-area-inset-bottom))]",
        className
      )}
    >
      <Button
        size="lg"
        onClick={onClick}
        loading={loading}
        disabled={disabled}
      >
        {children ?? label ?? t("landing.cta")}
      </Button>
    </div>
  );
}
