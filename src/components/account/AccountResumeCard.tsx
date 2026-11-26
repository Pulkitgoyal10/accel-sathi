"use client";

/** "Continue where you left off", for signed-in visitors. Guests see nothing. */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import { ACCOUNT_EVENT, askNudge, fetchResume } from "@/lib/accountClient";
import type { ResumeResponse } from "@/lib/accountContract";
import { readSavedProgress } from "@/lib/journeyStorage";
import { openSavedQuote, putQuoteInJourney, type OpenResult } from "@/lib/savedQuoteClient";

const formatInr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
const formatDay = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

const linkButton = "inline-flex min-h-[44px] items-center justify-center rounded-[12px] bg-[var(--color-brand)] px-4 text-sm font-semibold text-white";

/** `onShown` lets the page hide its this-tab-only card while this one is up. */
export function AccountResumeCard({ onShown }: { onShown: (shown: boolean) => void }) {
  const { t } = useLocale();
  const router = useRouter();
  const [data, setData] = useState<ResumeResponse | null>(null);
  const [tabStep, setTabStep] = useState<number | undefined>();
  const [waitingInr, setWaitingInr] = useState<number | undefined>();
  const [opening, setOpening] = useState(false);
  const [result, setResult] = useState<OpenResult | null>(null);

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

  async function open() {
    if (!quote) return;
    setOpening(true);
    setResult(await openSavedQuote(quote.id));
    setOpening(false);
  }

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

        {quote && (
          <div className="rounded-xl border border-[var(--color-border)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-[var(--color-ink)]">
                {t("resume.savedQuote", { amount: formatInr(quote.monthlyTotalInr), date: formatDay(quote.savedOn) })}
              </p>
              {quote.demo && <Pill variant="simulated">{t("resume.demo")}</Pill>}
            </div>

            {result?.status === "verified" ? (
              <div className="mt-2" data-testid="quote-verified">
                <p role="status" className="flex items-start gap-2 text-sm font-semibold text-[var(--color-success)]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {t("resume.verified")}
                </p>
                <ul className="mt-2 space-y-1 text-sm text-[var(--color-ink)]">
                  {result.opened.bundle.items.map((i) => (
                    <li key={i.productId} className="flex justify-between gap-3">
                      <span>{i.quantity > 1 ? `${i.productName} x${i.quantity}` : i.productName}</span>
                      <span className="whitespace-nowrap font-semibold">{t("quoteUi.perMo", { amount: formatInr(i.totalMonthlyInr) })}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  className="mt-3 min-h-[44px] w-full text-sm"
                  onClick={() => {
                    putQuoteInJourney(result.opened);
                    router.push("/journey?step=3");
                  }}
                >
                  {t("resume.useQuote")}
                </Button>
              </div>
            ) : result?.status === "changed" ? (
              <div className="mt-2" data-testid="quote-changed">
                <p role="alert" className="text-sm font-semibold text-[var(--color-ink)]">
                  {t("resume.changed")}
                </p>
                <Link href="/journey" className={`${linkButton} mt-2 w-full`}>
                  {t("resume.fresh")}
                </Link>
              </div>
            ) : (
              <>
                {result?.status === "error" && (
                  <p role="alert" className="mt-2 text-sm text-[var(--color-danger)]">
                    {t("resume.error")}
                  </p>
                )}
                <Button type="button" className="mt-2 min-h-[44px] w-full text-sm" loading={opening} disabled={opening} onClick={open}>
                  {t(opening ? "resume.opening" : "resume.open")}
                </Button>
              </>
            )}
          </div>
        )}

        {tabStep !== undefined ? (
          <Link href={`/journey?step=${tabStep}`} className="inline-flex min-h-[44px] items-center justify-center text-sm font-semibold text-[var(--color-ink)] underline">
            {t("journeyNav.resumeCta")}
          </Link>
        ) : (
          !quote && (
            <Link href="/journey" className={linkButton}>
              {t("resume.fresh")}
            </Link>
          )
        )}
      </div>
    </section>
  );
}
