"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { analyticsChoice, chooseAnalytics, rememberAsked, track } from "@/lib/track";

/**
 * Asked once, off until accepted. It sits in the page flow (never over a button) on the two pages
 * where a visit starts. It is in the server's HTML so that it never pushes the page down later; for a
 * visitor who has already answered, a cookie lets the server hide it from the first paint.
 */
export function AnalyticsBanner() {
  const { t, locale } = useLocale();
  const path = usePathname();
  // null until the browser has read the stored answer.
  const [ask, setAsk] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const startPage = path === "/" || path === "/journey";

  useEffect(() => {
    const unanswered = analyticsChoice() === null;
    if (!unanswered) rememberAsked();
    setAsk(unanswered);
    if (startPage) track("landing", { lang: locale });
  }, [startPage, locale]);

  if (ask === false || !startPage) return null;

  async function answer(granted: boolean) {
    if (!(await chooseAnalytics(granted))) return setFailed(true);
    setAsk(false);
    if (granted) track("landing", { lang: locale });
  }

  return (
    <section
      aria-label={t("analytics.title")}
      data-testid="analytics-banner"
      className="analytics-banner mx-auto mt-3 w-[calc(100%-1.5rem)] max-w-xl rounded-2xl border border-[var(--color-border)] bg-white p-3 text-xs"
    >
      <p className="text-[var(--color-ink)]">
        <strong>{t("analytics.title")}</strong> {t("analytics.body")}
      </p>
      {failed && (
        <p role="alert" className="mt-1 text-[#C62828]">
          {t("analytics.failed")}
        </p>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="min-h-[44px] text-xs" disabled={ask === null} onClick={() => void answer(false)}>
          {t("analytics.no")}
        </Button>
        <Button type="button" variant="outline" className="min-h-[44px] text-xs" disabled={ask === null} onClick={() => void answer(true)}>
          {t("analytics.yes")}
        </Button>
      </div>
    </section>
  );
}
