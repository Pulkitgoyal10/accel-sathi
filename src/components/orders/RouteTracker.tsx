"use client";

import { Building2, Check, Radio, Store, Truck } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import { ROUTE_STAGES, routeFraction } from "@/domain/progress";

/** Where each stage sits along the drawn road, 0 to 1. Van yard → tower → shop. */
const PLACES = [
  { Icon: Building2 },
  { Icon: Check },
  { Icon: Radio },
  { Icon: Store },
];

interface RouteTrackerProps {
  /** 0 to 3: the timeline's current stage. */
  stage: number;
  /** When each stage was reached, already formatted; missing entries are still to come. */
  times?: (string | undefined)[];
}

/** A flat road with a van that stands at the order's current stage. Always labelled as a simulated clock. */
export function RouteTracker({ stage, times = [] }: RouteTrackerProps) {
  const { t } = useLocale();
  const fraction = routeFraction(stage);
  const name = t(`order.stage_${ROUTE_STAGES[stage]}`);
  return (
    <div className="space-y-2" data-testid="route-tracker" data-stage={stage}>
      <p className="inline-block rounded-full bg-[#FEF3C7] px-3 py-1 text-xs font-bold text-[var(--color-warning)]">{t("order.simClock")}</p>
      <div
        className="relative mx-5 h-20"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={ROUTE_STAGES.length - 1}
        aria-valuenow={stage}
        aria-valuetext={name}
        aria-label={t("order.routeLabel")}
      >
        <div className="absolute inset-x-0 top-14 h-1.5 rounded-full bg-[var(--color-border)]" />
        <div className="absolute left-0 top-14 h-1.5 rounded-full bg-[var(--color-success)] transition-[width] duration-700" style={{ width: `${fraction * 100}%` }} />
        {PLACES.map(({ Icon }, i) => (
          <span
            key={ROUTE_STAGES[i]}
            className={`absolute top-[42px] flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border-2 bg-white ${
              i <= stage ? "border-[var(--color-success)] text-[var(--color-success)]" : "border-[var(--color-border)] text-[var(--color-muted)]"
            }`}
            style={{ left: `${routeFraction(i) * 100}%` }}
            aria-hidden="true"
          >
            <Icon className="h-4 w-4" />
          </span>
        ))}
        <span className="absolute top-1 -translate-x-1/2 text-[var(--color-brand)] transition-[left] duration-700" style={{ left: `${fraction * 100}%` }} data-testid="route-van" aria-hidden="true">
          <Truck className="h-8 w-8" />
        </span>
      </div>
      <p className="text-sm font-semibold" aria-live="polite">
        {t(`order.narrate_${ROUTE_STAGES[stage]}`)}
        {times[stage] && <span className="ml-1 font-normal text-[var(--color-muted)]">({times[stage]})</span>}
      </p>
    </div>
  );
}
