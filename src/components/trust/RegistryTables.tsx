"use client";

import React from "react";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import { RULE_REGISTRY } from "@/domain/rules";

/**
 * STRIDE rows. "built" rows describe controls that exist in this repo today;
 * "roadmap" rows are not built and are labelled as such.
 */
const STRIDE_ROWS: { id: string; letter: string; status: "built" | "roadmap" }[] = [
  { id: "s", letter: "S", status: "built" },
  { id: "t", letter: "T", status: "built" },
  { id: "r", letter: "R", status: "built" },
  { id: "l", letter: "R", status: "roadmap" },
  { id: "i", letter: "I", status: "built" },
  { id: "d", letter: "D", status: "built" },
  { id: "e", letter: "E", status: "built" },
  // V12: the surfaces v2 added. Evidence: docs/audit/V2_SECURITY_AUDIT.md.
  { id: "acc", letter: "S", status: "built" },
  { id: "pay", letter: "T", status: "built" },
  { id: "upl", letter: "D", status: "built" },
  { id: "agt", letter: "E", status: "built" },
];

export function RegistryTables() {
  const { t } = useLocale();

  return (
    <>
      {/* id="rules" and id="rule-<ID>": /verify links each rule code here (R5). */}
      <Card className="p-6 space-y-4 scroll-mt-20" id="rules" data-testid="rule-registry">
        <div>
          <h2 className="text-lg font-bold text-[var(--color-ink)]">{t("trustRegistry.rulesTitle")}</h2>
          <p className="text-xs text-[var(--color-muted)]">{t("trustRegistry.generated")}</p>
          <p className="text-xs text-[var(--color-muted)] mt-1">{t("trustRegistry.rulesIntro")}</p>
        </div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("trustRegistry.rulesTitle")}>
          <table className="w-full min-w-[640px] text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)]">
                <th className="py-2 pr-3 font-semibold">{t("trustRegistry.colRule")}</th>
                <th className="py-2 pr-3 font-semibold">{t("trustRegistry.colVersion")}</th>
                <th className="py-2 pr-3 font-semibold">{t("trustRegistry.colType")}</th>
                <th className="py-2 pr-3 font-semibold">{t("trustRegistry.colChecks")}</th>
                <th className="py-2 font-semibold">{t("trustRegistry.colBasis")}</th>
              </tr>
            </thead>
            <tbody>
              {RULE_REGISTRY.map((r) => (
                <tr key={r.id} id={`rule-${r.id}`} className="border-b border-[var(--color-border)] align-top scroll-mt-20 target:bg-[var(--color-brand-tint)]">
                  <td className="py-2 pr-3">
                    <code className="font-semibold text-[var(--color-ink)]">{r.id}</code>
                    <div className="text-[var(--color-muted)]">{r.title}</div>
                  </td>
                  <td className="py-2 pr-3 font-mono">{r.version}</td>
                  <td className="py-2 pr-3">
                    {r.kind === "eligibility" ? t("trustRegistry.kindEligibility") : t("trustRegistry.kindKyc")}
                  </td>
                  <td className="py-2 pr-3 text-[var(--color-ink)]">{r.checks}</td>
                  <td className="py-2 text-[var(--color-muted)]">{r.basis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-6 space-y-4" data-testid="stride-table">
        <div>
          <h2 className="text-lg font-bold text-[var(--color-ink)]">{t("trustRegistry.strideTitle")}</h2>
          <p className="text-xs text-[var(--color-muted)]">{t("trustRegistry.strideIntro")}</p>
        </div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("trustRegistry.strideTitle")}>
          <table className="w-full min-w-[640px] text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)]">
                <th className="py-2 pr-3 font-semibold">{t("trustRegistry.colThreat")}</th>
                <th className="py-2 pr-3 font-semibold">{t("trustRegistry.colControl")}</th>
                <th className="py-2 font-semibold">{t("trustRegistry.colStatus")}</th>
              </tr>
            </thead>
            <tbody>
              {STRIDE_ROWS.map((row) => (
                <tr key={row.id} className="border-b border-[var(--color-border)] align-top">
                  <td className="py-2 pr-3 text-[var(--color-ink)]">{t(`trustRegistry.${row.id}Threat`)}</td>
                  <td className="py-2 pr-3 text-[var(--color-muted)]">{t(`trustRegistry.${row.id}Control`)}</td>
                  <td className="py-2">
                    <Pill variant={row.status === "built" ? "valid" : "needs_confirmation"}>
                      {row.status === "built" ? t("trustRegistry.statusBuilt") : t("trustRegistry.statusRoadmap")}
                    </Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
