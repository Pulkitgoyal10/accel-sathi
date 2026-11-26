"use client";

/** "Continue where you left off", for signed-in visitors. Guests see nothing. */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/context/LocaleContext";
import { ACCOUNT_EVENT, askNudge, fetchResume } from "@/lib/accountClient";
import type { ResumeResponse } from "@/lib/accountContract";
import { readSavedProgress } from "@/lib/journeyStorage";
import { formatInr, primaryLink, SavedQuoteBlock } from "./SavedQuoteBlock";

/** `onShown` lets the page hide its this-tab-only card while this one is up. */
export function AccountResumeCard({ onShown }: { onShown: (shown: boolean) => void }) {
  const { t } = useLocale();
  const [data, setData] = useState<ResumeResponse | null>(null);
  const [tabStep, setTabStep] = useState<number | undefined>();
  const [waitingInr, setWaitingInr] = useState<number | undefined>();

  useEffect(() => {
    let live = true;
    const load = async () => {
      const next = await fetchResume();
      if (!live) return;
      setData(next);
      setTabStep(readSavedProgress());
      if (next?.signedIn && next.quote) {
        // The return banner is a nudge: consent and cooldown decide whether it appears.
        const nudge = await askNudge({ moments: ["return_visit"] });
        if (live && nudge?.id === "return_quote_waiting") setWaitingInr(nudge.amountInr);
      }
    };
    void load();
    window.addEventListener(ACCOUNT_EVENT, load);
    return () => {
      live = false;
      window.removeEventListener(ACCOUNT_EVENT, load);
    };
  }, []);

  const shown = !!data?.signedIn && !!(data.journey || data.quote);
  useEffect(() => onShown(shown), [shown, onShown]);
  if (!shown || !data) return null;
  const { journey, quote } = data;
  const step = tabStep ?? journey?.step;

  return (
    <section className="container pt-6" aria-labelledby="account-resume-title">
      <div data-testid="account-resume" className="mx-auto flex max-w-3xl flex-col gap-3 rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-xs">
        <div>
          <h2 id="account-resume-title" className="text-base font-bold text-[var(--color-ink)]">
            {t("resume.title")}
          </h2>
          {step !== undefined && <p className="text-xs text-[var(--color-muted)]">{t("journeyNav.resumeStep", { step })}</p>}
        </div>

        {waitingInr !== undefined && (
          <p role="status" data-testid="quote-waiting" className="rounded-xl bg-[var(--color-brand-tint)] px-3.5 py-2.5 text-sm font-semibold text-[#9B001D]">
            {t("resume.waiting", { amount: formatInr(waitingInr) })}
          </p>
        )}

        {quote && <SavedQuoteBlock quote={quote} />}

        {tabStep !== undefined ? (
          <Link href={`/journey?step=${tabStep}`} className="inline-flex min-h-[44px] items-center justify-center text-sm font-semibold text-[var(--color-ink)] underline">
            {t("journeyNav.resumeCta")}
          </Link>
        ) : (
          !quote && (
            <Link href="/journey" className={primaryLink}>
              {t("resume.fresh")}
            </Link>
          )
        )}
      </div>
    </section>
  );
}
