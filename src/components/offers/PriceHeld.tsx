"use client";

import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import { formatRemaining, quoteExpiryMs } from "@/lib/quoteExpiry";

/** How long the price on screen stays valid: the time left on its signed quote token. */
export function PriceHeld({ quoteToken }: { quoteToken: string | undefined }) {
  const { t } = useLocale();
  const [now, setNow] = useState<number | null>(null);

  // The clock starts after mount, so the server and first client render agree.
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const expires = quoteToken ? quoteExpiryMs(quoteToken) : null;
  if (expires === null || now === null) return null;
  const left = formatRemaining(expires - now);
  return (
    <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-ink)]" data-testid="price-held">
      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
      {left ? t("offers.priceHeld", { time: left }) : t("offers.priceExpired")}
    </p>
  );
}
