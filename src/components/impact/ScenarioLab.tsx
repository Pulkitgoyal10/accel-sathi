"use client";

import React, { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import { impactBase, inputsForRates, runImpactModel, type ImpactInputs } from "@/domain/impactModel";
import aggregates from "@/data/aggregates.json";
import { Ticker, inr } from "./Ticker";

const BASE = impactBase(aggregates);
export const PRESETS = ["Today", "Conservative", "Base", "Stretch"] as const;
const ratesOf = (name: string) => aggregates.scenarioTable.find((s) => s.name === name)!.rates;

const SLIDERS: { key: keyof ImpactInputs; min: number; max: number }[] = [
  { key: "visitDropCutPct", min: 0, max: 100 },
  { key: "quoteDropCutPct", min: 0, max: 100 },
  { key: "kycFailurePct", min: 5, max: 45 },
  { key: "gstinGapClosedPct", min: 0, max: 50 },
  { key: "contactRate", min: 60, max: 80 },
  { key: "activationRate", min: 55, max: 80 },
];

export function ScenarioLab() {
  const { t } = useLocale();
  const [inputs, setInputs] = useState<ImpactInputs>(() => inputsForRates(BASE, ratesOf("Conservative")));
  const [preset, setPreset] = useState<string | null>("Conservative");
  const result = runImpactModel(BASE, inputs);

  return (
    <section aria-labelledby="lab-title" data-testid="impact-lab">
      <Card className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="lab-title" className="text-lg font-bold text-[var(--color-ink)]">{t("impact.lab.title")}</h2>
          <Pill variant="incomplete" label={t("impact.lab.pill")} />
        </div>
        <p className="text-xs text-[var(--color-muted)]">{t("impact.lab.intro")}</p>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={t("impact.lab.presets")}>
          {PRESETS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={preset === name}
              data-testid={`preset-${name}`}
              onClick={() => {
                setPreset(name);
                setInputs(inputsForRates(BASE, ratesOf(name)));
              }}
              className={`min-h-[44px] rounded-xl border px-2 text-sm font-semibold ${
                preset === name ? "bg-[#0F1A2E] text-white border-[#0F1A2E]" : "bg-white text-[var(--color-ink)] border-[var(--color-border)]"
              }`}
            >
              {t(`impact.lab.preset_${name}` as "impact.lab.preset_Base")}
            </button>
          ))}
        </div>

        <dl className="grid grid-cols-3 gap-2 text-center" aria-live="polite">
          <div className="rounded-xl bg-[var(--color-background)] p-2.5">
            <dt className="text-[11px] text-[var(--color-muted)]">{t("impact.lab.customers")}</dt>
            <dd className="text-xl font-black text-[var(--color-ink)]"><Ticker value={result.customers} testId="lab-customers" /></dd>
          </div>
          <div className="rounded-xl bg-[var(--color-background)] p-2.5">
            <dt className="text-[11px] text-[var(--color-muted)]">{t("impact.lab.cac")}</dt>
            <dd className="text-xl font-black text-[var(--color-brand)]"><Ticker value={result.cacInr} format={inr} testId="lab-cac" /></dd>
          </div>
          <div className="rounded-xl bg-[var(--color-background)] p-2.5">
            <dt className="text-[11px] text-[var(--color-muted)]">{t("impact.lab.lift", { n: BASE.baselineCustomers })}</dt>
            <dd className="text-xl font-black text-[var(--color-ink)]" data-testid="lab-lift">
              {result.lift >= 0 ? "+" : ""}
              {result.lift} <span className="text-xs">({result.liftPct}%)</span>
            </dd>
          </div>
        </dl>

        <div className="grid gap-3 sm:grid-cols-2">
          {SLIDERS.map(({ key, min, max }) => {
            const value = inputs[key];
            return (
              <label key={key} className="block text-xs font-semibold text-[var(--color-ink)]">
                <span className="flex justify-between gap-2">
                  <span>{t(`impact.lab.s_${key}` as "impact.lab.s_contactRate")}</span>
                  <span className="tabular-nums">{Math.round(value * 10) / 10}%</span>
                </span>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step="any"
                  value={value}
                  data-testid={`slider-${key}`}
                  onChange={(e) => {
                    setPreset(null);
                    setInputs((i) => ({ ...i, [key]: Number(e.target.value) }));
                  }}
                  className="mt-1 block h-11 w-full accent-[#E4002B]"
                />
              </label>
            );
          })}
        </div>

        <p className="text-xs text-[var(--color-ink)]">
          {t("impact.lab.rates")} <span className="font-mono">{result.rates.map((r) => Math.round(r * 100) / 100).join(" · ")}</span>
          {result.gstinExtra > 0 && <> · {t("impact.lab.gstinExtra", { n: result.gstinExtra })}</>}
        </p>
        <p className="text-[11px] text-[var(--color-muted)] border-t border-[var(--color-border)] pt-2">
          {t("impact.lab.source", { budget: inr(BASE.budgetInr) })}
        </p>
      </Card>
    </section>
  );
}
