"use client";

import React from "react";
import { Card } from "@/components/ui/Card";
import { useLocale } from "@/context/LocaleContext";
import report from "@/data/eval-report.json";
import type { TranslationKey } from "@/lib/i18n";

/** The latest live eval run. Every number here is written by scripts/eval-live.ts. */
export function AiEvalCard() {
  const { t } = useLocale();
  return (
    <Card className="p-6 space-y-3 scroll-mt-20" id="ai-evals" data-testid="ai-evals">
      <h2 className="text-lg font-bold text-[var(--color-ink)]">{t("aiEvals.title")}</h2>
      <p className="text-sm text-[var(--color-ink)]">
        {t("aiEvals.run", { date: report.date, passed: report.passed, total: report.total })}
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {report.categories.map((c) => (
          <li
            key={c.category}
            className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3 text-sm"
            data-testid={`ai-eval-${c.category}`}
          >
            <span className="font-semibold text-[var(--color-ink)]">{t(`aiEvals.${c.category}` as TranslationKey)}</span>
            <span className="font-bold tabular-nums text-[var(--color-ink)]">
              {c.passed}/{c.total}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-[var(--color-ink)]">{t("aiEvals.mismatch", { n: report.amountMismatches })}</p>
      <p className="text-xs leading-relaxed text-[var(--color-muted)]">
        {t("aiEvals.how", { rules: report.decidedByRules, model: report.modelReplyShown, blocked: report.modelReplyBlocked, down: report.modelUnavailable, sorted: report.modelOnlyClassified })}
      </p>
      <p className="text-xs leading-relaxed text-[var(--color-muted)]">{t("aiEvals.limits")}</p>
    </Card>
  );
}
