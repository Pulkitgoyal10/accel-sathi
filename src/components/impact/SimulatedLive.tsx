"use client";

import React, { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Pause, Play, StepForward } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { advanceSim, emptySim, SIM_STAGES } from "@/domain/impactSim";
import aggregates from "@/data/aggregates.json";
import { Ticker, num } from "./Ticker";

export const TICK_MS = 2000;
const LEADS_PER_TICK = 25;
const WARM_UP = 200;

const RATES = aggregates.scenarioTable.find((s) => s.name === "Conservative")!.rates;
const REASONS = aggregates.dropReasonsByStage as Record<string, Record<string, number>>;
const next = (state: ReturnType<typeof emptySim>, n: number) => advanceSim(state, n, RATES, REASONS);

const W = 340;
const ROW = 76;
const TRUNK = 150;

/** A top-to-bottom Sankey: the trunk is the leads still in, each side ribbon the leads lost there. */
function DropFlow({ reached, drops }: { reached: number[]; drops: Record<string, Record<string, number>> }) {
  const { t } = useLocale();
  const all = Math.max(1, reached[0]);
  const width = (n: number) => Math.max(2, (n / all) * TRUNK);
  return (
    <svg viewBox={`0 0 ${W} ${ROW * (SIM_STAGES.length - 1) + 30}`} className="w-full h-auto" role="img" aria-label={t("impact.sim.flowAria")}>
      {SIM_STAGES.map((stage, i) => {
        const y = i * ROW;
        const w = width(reached[i]);
        const nextW = i + 1 < SIM_STAGES.length ? width(reached[i + 1]) : 0;
        const lost = i + 1 < SIM_STAGES.length ? reached[i] - reached[i + 1] : 0;
        const lostW = (lost / all) * TRUNK;
        const top = Object.entries(drops[stage] ?? {}).sort((a, b) => b[1] - a[1])[0];
        return (
          <g key={stage}>
            {i + 1 < SIM_STAGES.length && (
              <>
                <path d={`M0,${y + 20} L${nextW},${y + 20} L${nextW},${y + ROW} L0,${y + ROW} Z`} fill="#0F1A2E" opacity={0.18} />
                {lost > 0 && (
                  <path
                    d={`M${nextW},${y + 20} C${nextW},${y + 48} ${TRUNK},${y + 38} 168,${y + 38} L168,${y + 38 + Math.max(2, lostW)} C${TRUNK},${y + 38 + Math.max(2, lostW)} ${nextW},${y + 56} ${nextW},${y + ROW} L${w},${y + 20} Z`}
                    fill="#E4002B"
                    opacity={0.35}
                  />
                )}
              </>
            )}
            <rect x={0} y={y + 4} width={w} height={16} rx={3} fill="#0F1A2E" />
            <text x={Math.min(w + 6, 168)} y={y + 16} fontSize={11} fontWeight={700} fill="#0F1A2E">
              {t(`impact.stage.${i}` as "impact.stage.0")} · {num(reached[i])}
            </text>
            {lost > 0 && (
              <>
                <text x={174} y={y + 44} fontSize={11} fontWeight={700} fill="#9B001D">
                  −{num(lost)}
                </text>
                {top && (
                  <text x={174} y={y + 58} fontSize={9} fill="#5B6475">
                    {top[0].length > 34 ? `${top[0].slice(0, 33)}…` : top[0]}
                  </text>
                )}
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function SimulatedLive() {
  const { t } = useLocale();
  const reduced = useReducedMotion();
  const [sim, setSim] = useState(() => next(emptySim(), WARM_UP));
  const [choice, setChoice] = useState<boolean | null>(null);
  // With reduced motion nothing ticks by itself unless the visitor presses play.
  const running = choice ?? !reduced;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setSim((s) => next(s, LEADS_PER_TICK)), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  const live = sim.reached[sim.reached.length - 1];

  return (
    <section aria-labelledby="sim-title" data-testid="impact-simulated">
      <Card className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="sim-title" className="text-lg font-bold text-[var(--color-ink)]">{t("impact.sim.title")}</h2>
          <Pill variant="simulated" label={t("common.simulatedTag")} />
        </div>
        <p className="text-xs text-[var(--color-muted)]">{t("impact.sim.intro")}</p>

        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            [t("impact.sim.leads"), <Ticker key="l" value={sim.leads} testId="sim-leads" />],
            [t("impact.sim.live"), <Ticker key="a" value={live} testId="sim-live" />],
            [t("impact.sim.rate"), `${((live / sim.leads) * 100).toFixed(1)}%`],
          ].map(([label, value], i) => (
            <div key={i} className="rounded-xl bg-[var(--color-background)] p-2.5">
              <dt className="text-[11px] text-[var(--color-muted)]">{label}</dt>
              <dd className="text-lg font-black text-[var(--color-ink)]">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex gap-2">
          <Button type="button" variant="outline" className="min-h-[44px] text-sm" data-testid="sim-toggle" onClick={() => setChoice(!running)}>
            {running ? <Pause className="w-4 h-4 mr-1.5" /> : <Play className="w-4 h-4 mr-1.5" />}
            {t(running ? "impact.sim.pause" : "impact.sim.play")}
          </Button>
          {!running && (
            <Button type="button" variant="outline" className="min-h-[44px] text-sm" onClick={() => setSim((s) => next(s, LEADS_PER_TICK))}>
              <StepForward className="w-4 h-4 mr-1.5" />
              {t("impact.sim.step")}
            </Button>
          )}
        </div>

        <div className="mx-auto w-full max-w-lg">
          <DropFlow reached={sim.reached} drops={sim.drops} />
        </div>
        <p className="text-[11px] text-[var(--color-muted)] border-t border-[var(--color-border)] pt-2">{t("impact.sim.source", { seed: String(sim.seed) })}</p>
      </Card>
    </section>
  );
}
