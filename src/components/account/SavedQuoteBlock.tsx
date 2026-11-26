"use client";

/** One saved quote: its summary, and reopening it with the price checked again. */
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import { openSavedQuote, putQuoteInJourney, type OpenResult } from "@/lib/savedQuoteClient";

export const formatInr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
export const formatDay = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

export const primaryLink = "inline-flex min-h-[44px] items-center justify-center rounded-[12px] bg-[var(--color-brand)] px-4 text-sm font-semibold text-white";

export interface SavedQuoteSummary {
  id: string;
  monthlyTotalInr: number;
  savedOn: string;
  demo: boolean;
  expired?: boolean;
  /** Shown before the quote is reopened. */
  items?: { name: string; qty: number }[];
}

export function SavedQuoteBlock({ quote }: { quote: SavedQuoteSummary }) {
  const { t } = useLocale();
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [result, setResult] = useState<OpenResult | null>(null);

  async function open() {
    setOpening(true);
    setResult(await openSavedQuote(quote.id));
    setOpening(false);
  }

  return (
    <div className="rounded-xl border border-[var(--color-border)] p-3" data-testid="saved-quote">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--color-ink)]">
          {t("resume.savedQuote", { amount: formatInr(quote.monthlyTotalInr), date: formatDay(quote.savedOn) })}
        </p>
        {quote.demo && <Pill variant="simulated">{t("resume.demo")}</Pill>}
      </div>
      {quote.items && result?.status !== "verified" && (
        <p className="mt-1 text-xs text-[var(--color-muted)]">{quote.items.map((i) => (i.qty > 1 ? `${i.name} x${i.qty}` : i.name)).join(", ")}</p>
      )}

      {quote.expired ? (
        <div className="mt-2">
          <p className="text-sm text-[var(--color-muted)]">{t("account.quoteExpired")}</p>
          <Link href="/journey" className={`${primaryLink} mt-2 w-full`}>
            {t("resume.fresh")}
          </Link>
        </div>
      ) : result?.status === "verified" ? (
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
          <Link href="/journey" className={`${primaryLink} mt-2 w-full`}>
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
  );
}
