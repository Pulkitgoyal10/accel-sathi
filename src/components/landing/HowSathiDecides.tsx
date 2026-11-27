"use client";

import { Brain, Scale, ShieldCheck } from "lucide-react";
import { fadeUp, stagger } from "@/components/motion/presets";
import { useLocale } from "@/context/LocaleContext";

const STEPS = [
  { key: "explain", Icon: Brain },
  { key: "decide", Icon: Scale },
  { key: "remember", Icon: ShieldCheck },
] as const;

/** Explain → Decide → Remember with consent, joined by a moving line (still for reduced motion). */
export function HowSathiDecides() {
  const { t } = useLocale();
  return (
    <section className="container space-y-4 py-10" aria-labelledby="how-title" data-testid="how-sathi">
      <h2 id="how-title" className="text-center text-xl font-bold">
        {t("home.how.title")}
      </h2>
      <ol className="mx-auto flex max-w-4xl flex-col items-stretch md:flex-row">
        {STEPS.map(({ key, Icon }, i) => (
          <li key={key} className="flex flex-1 flex-col items-center md:flex-row">
            {i > 0 && (
              <>
                <svg width="2" height="28" className="md:hidden" aria-hidden="true">
                  <line x1="1" y1="0" x2="1" y2="28" stroke="var(--color-brand)" strokeWidth="2" className="motion-flow" />
                </svg>
                <svg width="28" height="2" className="hidden shrink-0 md:block" aria-hidden="true">
                  <line x1="0" y1="1" x2="28" y2="1" stroke="var(--color-brand)" strokeWidth="2" className="motion-flow" />
                </svg>
              </>
            )}
            <div className={`${fadeUp} h-full w-full space-y-2 rounded-2xl border border-[var(--color-border)] bg-white p-4 text-center`} style={stagger(i * 2)}>
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-brand-tint)] text-[var(--color-brand)]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-base font-bold">{t(`home.how.${key}Title`)}</h3>
              <p className="text-sm leading-relaxed text-[var(--color-muted)]">{t(`home.how.${key}`)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
