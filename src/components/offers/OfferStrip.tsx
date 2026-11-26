"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Tag } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { useLocale } from "@/context/LocaleContext";
import type { CartProfile } from "@/lib/cartContract";
import { offersResponseSchema, type OffersData } from "@/lib/offersContract";

const inr = new Intl.NumberFormat("en-IN");

/** The offers for what is on screen. If they cannot be read there is simply no strip. */
export function OfferStrip({ productIds, profile }: { productIds: string[]; profile?: CartProfile }) {
  const { t, locale } = useLocale();
  const [data, setData] = useState<OffersData | null>(null);
  const key = JSON.stringify({ productIds: [...productIds].sort(), profile });

  useEffect(() => {
    const abort = new AbortController();
    setData(null);
    fetch("/api/offers", { method: "POST", headers: { "content-type": "application/json" }, body: key, signal: abort.signal })
      .then(async (res) => offersResponseSchema.safeParse(await res.json()))
      .then((parsed) => parsed.success && setData(parsed.data))
      .catch(() => undefined);
    return () => abort.abort();
  }, [key]);

  if (!data || (data.offers.length === 0 && data.pickedToday.length === 0)) return null;
  const day = new Intl.DateTimeFormat(`${locale}-IN`, { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

  const text = (o: OffersData["offers"][number]) => {
    if (o.kind === "setup_waived") return t("offers.setupWaived", { amount: `₹${inr.format(o.amountInr ?? 0)}` });
    if (o.kind === "install_slot") return t("offers.installSlot", { day: day.format(new Date(`${o.orderBy}T00:00:00Z`)) });
    if (o.kind === "yearly_saving") return `${o.title?.[locale]} · ${t("offers.yearlyAmount", { amount: `₹${inr.format(o.amountInr ?? 0)}` })}`;
    return o.title?.[locale] ?? "";
  };

  return (
    <section className="space-y-2 rounded-[var(--radius-card)] border border-dashed border-[var(--color-brand)] bg-white p-3" aria-label={t("offers.title")} data-testid="offer-strip">
      <h2 className="flex items-center gap-1.5 text-sm font-bold">
        <Tag className="h-4 w-4 text-[var(--color-brand)]" aria-hidden="true" />
        {t("offers.title")}
      </h2>
      <ul className="space-y-2">
        {data.offers.map((o) => (
          <li key={o.id} className="text-sm" data-testid="offer" data-demo={o.demo}>
            <span className="mr-1.5">{text(o)}</span>
            {o.demo ? <Badge variant="warning">{t("offers.demo")}</Badge> : <Badge variant="success">{t("offers.realRule")}</Badge>}
            {o.ruleId && (
              <Link href={`/trust#rule-${o.ruleId}`} className="ml-1 inline-flex min-h-[44px] items-center font-mono text-xs font-bold text-[#B30022] underline underline-offset-4">
                {o.ruleId}
              </Link>
            )}
          </li>
        ))}
        {data.pickedToday.map((p) => (
          <li key={p.productId} className="text-sm" data-testid="picked-today">
            <span className="mr-1.5">{t("offers.pickedToday", { name: p.productName, n: p.count })}</span>
            <Badge variant="neutral">{t("products.demoData")}</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}
