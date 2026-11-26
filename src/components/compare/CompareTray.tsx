"use client";

import React from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { compareUrl, MAX_COMPARE, MIN_COMPARE } from "@/lib/compare";

interface CompareTrayProps {
  items: { productId: string; productName: string }[];
  onRemove: (id: string) => void;
  onClear: () => void;
}

/** The compare half of the sticky tray: what is ticked, and the way to the table. */
export function CompareTray({ items, onRemove, onClear }: CompareTrayProps) {
  const { t } = useLocale();
  const ready = items.length >= MIN_COMPARE;

  return (
    <div className="space-y-1.5" data-testid="compare-tray">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-[var(--color-ink)]" aria-live="polite">
          {t("compare.selected", { n: items.length, max: MAX_COMPARE })}
          {!ready && <span className="text-[var(--color-muted)]"> {t("compare.needTwo")}</span>}
        </p>
        <button type="button" className="min-h-[44px] shrink-0 px-2 text-xs font-bold text-[#B30022] underline" onClick={onClear}>
          {t("compare.clear")}
        </button>
      </div>
      <div className="flex items-center gap-2">
        <ul className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
          {items.map((p) => (
            <li key={p.productId} className="shrink-0">
              <button
                type="button"
                className="inline-flex min-h-[44px] max-w-40 items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-2 text-xs font-semibold"
                onClick={() => onRemove(p.productId)}
                aria-label={t("compare.remove", { name: p.productName })}
              >
                <span className="truncate">{p.productName}</span>
                <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        {ready ? (
          <Button asChild variant="secondary" className="min-h-[44px] shrink-0 px-3 text-sm">
            <Link href={compareUrl(items.map((p) => p.productId))} data-testid="compare-go">
              {t("compare.go", { n: items.length })}
            </Link>
          </Button>
        ) : (
          <Button type="button" variant="outline" className="min-h-[44px] shrink-0 px-3 text-sm" disabled data-testid="compare-go">
            {t("compare.go", { n: items.length })}
          </Button>
        )}
      </div>
    </div>
  );
}
