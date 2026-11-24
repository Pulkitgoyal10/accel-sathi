"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Lock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useLocale } from "@/context/LocaleContext";
import { saveBrowsePick } from "@/lib/browsePick";
import type { BrowseProduct } from "@/domain/browse";

interface BrowseListProps {
  total: number;
  available: BrowseProduct[];
  needGstin: BrowseProduct[];
}

const inr = new Intl.NumberFormat("en-IN");

function priceRange(p: BrowseProduct): string {
  const lo = inr.format(p.priceMinInrPerMonth);
  const hi = inr.format(p.priceMaxInrPerMonth);
  return lo === hi ? `₹${lo}` : `₹${lo} – ₹${hi}`;
}

export function BrowseList({ total, available, needGstin }: BrowseListProps) {
  const { t } = useLocale();
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);

  function pick(p: BrowseProduct) {
    saveBrowsePick({ productId: p.productId, productName: p.productName });
    router.push("/journey");
  }

  const toggleLabel = showAll
    ? t("browse.hideRest", { n: needGstin.length })
    : t("browse.showAll", { total, n: needGstin.length });

  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--color-muted)]" data-testid="browse-count">
        {t("browse.availableCount", { n: available.length, total })}
      </p>

      {available.length === 0 ? (
        <Card className="p-5 text-sm text-[var(--color-muted)]">{t("browse.empty")}</Card>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-label={t("browse.availableLabel")}>
          {available.map((p) => (
            <li key={p.productId} data-testid="browse-available" data-product-id={p.productId}>
              <Card className="p-4 h-full flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-sm text-[var(--color-ink)]">{p.productName}</h3>
                  <span className="text-[10px] font-semibold text-[#0d6347] bg-[#E6F4EF] rounded-full px-2 py-0.5 shrink-0 inline-flex items-center gap-1">
                    <Check className="w-3 h-3" aria-hidden="true" />
                    {t("browse.noGstin")}
                  </span>
                </div>
                <p className="text-xs text-[var(--color-muted)] leading-snug flex-1">{p.description}</p>
                <p className="text-xs text-[var(--color-ink)]">
                  <strong>{priceRange(p)}</strong>
                  {t("general.per_month")} · {t("browse.installDays", { n: p.typicalInstallDays })}
                </p>
                <Button type="button" variant="primary" size="md" className="w-full min-h-[44px]" onClick={() => pick(p)}>
                  {t("browse.pick")}
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {needGstin.length > 0 && (
        <div className="space-y-3">
          <button
            type="button"
            aria-expanded={showAll}
            aria-controls="browse-need-gstin"
            onClick={() => setShowAll((v) => !v)}
            className="w-full min-h-[44px] rounded-xl border-2 border-[var(--color-border)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--color-ink)] flex items-center justify-between gap-2 hover:border-gray-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand)]"
            data-testid="browse-toggle"
          >
            <span>{toggleLabel}</span>
            <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${showAll ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>

          {showAll && (
            <ul id="browse-need-gstin" className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-label={t("browse.needGstinLabel")}>
              {needGstin.map((p) => (
                <li key={p.productId} data-testid="browse-need-gstin" data-product-id={p.productId}>
                  <Card className="p-4 h-full flex flex-col gap-2 bg-[var(--color-background)]">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-sm text-[var(--color-ink)]">{p.productName}</h3>
                      <span className="text-[10px] font-semibold text-[var(--color-warning)] bg-[#FEF3C7] rounded-full px-2 py-0.5 shrink-0 inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        {t("browse.needsGstin")}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-muted)] leading-snug">{p.description}</p>
                    <p className="text-xs text-[var(--color-ink)]">
                      <strong>{priceRange(p)}</strong>
                      {t("general.per_month")}
                    </p>
                    <p className="text-[11px] text-[var(--color-muted)] leading-snug">
                      <span className="font-mono font-semibold">{p.gstinRuleId}</span>: {p.gstinReason}
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
