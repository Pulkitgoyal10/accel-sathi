"use client";

import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { useLocale } from "@/context/LocaleContext";

/** What lives where. Each period here matches a TTL or job in the code. */
const STORES = ["browser", "redis", "postgres", "mongo"] as const;
const COLUMNS = ["what", "keep", "protect"] as const;

export function DataMap() {
  const { t } = useLocale();
  return (
    <Card className="p-6 space-y-3 scroll-mt-20" id="data-map" data-testid="data-map">
      <h2 className="text-lg font-bold text-[var(--color-ink)]">{t("trustMap.title")}</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {STORES.map((store) => (
          <li key={store} className="space-y-1.5 rounded-xl border border-[var(--color-border)] p-3" data-testid={`store-${store}`}>
            <h3 className="text-sm font-bold">{t(`trustMap.${store}.name`)}</h3>
            <dl className="space-y-1 text-sm">
              {COLUMNS.map((column) => (
                <div key={column}>
                  <dt className="text-xs font-semibold text-[var(--color-muted)]">{t(`trustMap.${column}`)}</dt>
                  <dd>{t(`trustMap.${store}.${column}`)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <p className="text-sm">{t("trustMap.consent")}</p>
      <ul className="flex flex-wrap gap-x-4">
        {[
          ["/account/privacy", "privacy"],
          ["/verify", "verify"],
          ["/break-it", "breakIt"],
        ].map(([href, key]) => (
          <li key={href}>
            <Link href={href} className="inline-flex min-h-[44px] items-center text-sm font-bold text-[#B30022] underline">
              {t(`trustMap.${key}`)}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
