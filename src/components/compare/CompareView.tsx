"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Plus, X } from "lucide-react";
import { useBundlePicks } from "@/components/products/useBundlePicks";
import { unitKey } from "@/components/products/labels";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useLocale } from "@/context/LocaleContext";
import { getProductMidPrice, type Product } from "@/domain/catalogue";
import type { BusinessProfile } from "@/domain/eligibility";
import { failedRuleIds, installEstimate, productVerdict } from "@/domain/productPage";
import { compareUrl, MAX_COMPARE, MIN_COMPARE } from "@/lib/compare";
import type { Locale } from "@/lib/i18n";
import { fallbackImages } from "@/lib/productDetail";
import { readSavedProfile } from "@/lib/savedProfile";
import { useCompare } from "./useCompare";

const inr = new Intl.NumberFormat("en-IN");
const money = (n: number) => `₹${inr.format(n)}`;

type Specs = Record<Locale, { label: string; value: string }[]> | null;

interface CompareViewProps {
  catalogue: Product[];
  ids: string[];
  specs: Record<string, Specs>;
  truncated: boolean;
  unknown: boolean;
}

export function CompareView({ catalogue, ids, specs, truncated, unknown }: CompareViewProps) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const bundle = useBundlePicks(catalogue);
  const compare = useCompare();
  const [savedProfile, setSavedProfile] = useState<BusinessProfile | undefined>(undefined);
  useEffect(() => setSavedProfile(readSavedProfile()), []);

  const products = ids.map((id) => catalogue.find((p) => p.productId === id)!);

  function remove(id: string) {
    const next = ids.filter((x) => x !== id);
    compare.set(next);
    router.replace(compareUrl(next), { scroll: false });
  }

  const back = (
    <Link href="/products" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#B30022]">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      {t("pdp.back")}
    </Link>
  );
  const notes = (
    <>
      {truncated && <p className="text-xs text-[var(--color-warning)]">{t("compare.truncated", { max: MAX_COMPARE })}</p>}
      {unknown && <p className="text-xs text-[var(--color-warning)]">{t("compare.unknown")}</p>}
    </>
  );

  if (products.length < MIN_COMPARE) {
    return (
      <div className="container max-w-3xl space-y-4 py-4">
        {back}
        <h1 className="text-2xl font-extrabold">{t("compare.title")}</h1>
        {notes}
        <Card className="space-y-3 text-center" data-testid="compare-empty">
          <p className="text-sm">{t("compare.empty", { min: MIN_COMPARE })}</p>
          <Button asChild className="min-h-[44px] text-sm">
            <Link href="/products">{t("compare.choose")}</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const columns = products.length;
  const specLabels = [
    ...new Set(products.flatMap((p) => specs[p.productId]?.[locale].map((s) => s.label) ?? [])),
  ];

  /** One attribute: its name across the full width, then one value under each product. */
  const row = (key: string, label: string, cell: (p: Product) => React.ReactNode) => (
    <React.Fragment key={key}>
      <tr>
        <th id={`attr-${key}`} colSpan={columns} scope="colgroup" className="bg-[var(--color-bg)] px-2 py-1.5 text-left text-xs font-bold text-[var(--color-muted)]">
          {label}
        </th>
      </tr>
      <tr className="align-top">
        {products.map((p) => (
          <td key={p.productId} headers={`col-${p.productId} attr-${key}`} className="break-words px-2 py-2 text-sm" data-attr={key} data-product-id={p.productId}>
            {cell(p)}
          </td>
        ))}
      </tr>
    </React.Fragment>
  );

  return (
    <div className="container max-w-5xl space-y-3 py-4">
      {back}
      <h1 className="text-2xl font-extrabold">{t("compare.title")}</h1>
      <p className="text-xs text-[var(--color-muted)]">{t("products.priceNote")}</p>
      <p className="text-xs text-[var(--color-muted)]">{t(savedProfile ? "pdp.basisSaved" : "pdp.basisGuest")}</p>
      {notes}

      <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-border)] bg-white">
        <table className="w-full table-fixed" data-testid="compare-table">
          <caption className="sr-only">{t("compare.title")}</caption>
          <thead>
            <tr className="align-top">
              {products.map((p) => (
                <th key={p.productId} id={`col-${p.productId}`} scope="col" className="px-2 py-2 text-left font-normal">
                  <Image
                    src={fallbackImages(p)[0].src}
                    alt=""
                    width={400}
                    height={267}
                    sizes="(min-width: 1024px) 320px, 33vw"
                    className="aspect-[3/2] h-auto w-full rounded-lg object-cover"
                  />
                  <Link href={`/products/${p.productId}`} className="mt-1 flex min-h-[44px] items-center break-words text-sm font-bold underline underline-offset-2">
                    {p.productName}
                  </Link>
                  <button
                    type="button"
                    className="inline-flex min-h-[44px] items-center gap-1 text-xs text-[var(--color-muted)]"
                    onClick={() => remove(p.productId)}
                    aria-label={t("compare.remove", { name: p.productName })}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("compare.removeShort")}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row("price", t("compare.price"), (p) => (
              <>
                <strong className="text-base">{money(getProductMidPrice(p))}</strong>
                <span className="block text-xs text-[var(--color-muted)]">
                  {t("general.per_month")} · {t(unitKey(p.unit))}
                </span>
              </>
            ))}
            {row("range", t("compare.range"), (p) => `${money(p.priceMinInrPerMonth)} – ${money(p.priceMaxInrPerMonth)}`)}
            {row("setup", t("compare.setup"), (p) => (p.oneTimeSetupInr > 0 ? money(p.oneTimeSetupInr) : t("pdp.noSetupFee")))}
            {row("install", t("compare.install"), (p) => {
              const days = installEstimate(p);
              return t("compare.installDays", days);
            })}
            {row("eligibility", t("pdp.worksForYou"), (p) => {
              const verdict = productVerdict(p, savedProfile);
              const tone = { works: "success", depends: "warning", blocked: "warning" } as const;
              return (
                <div data-testid="compare-verdict" data-status={verdict.status} className="space-y-1">
                  <Badge variant={tone[verdict.status]}>{t(`pdp.status.${verdict.status}`)}</Badge>
                  {failedRuleIds(verdict).map((id) => (
                    <p key={id} className="text-xs">
                      {t(`pdp.rule.${id}.fail`)}{" "}
                      <Link href={`/trust#rule-${id}`} className="inline-flex min-h-[44px] items-center font-mono font-bold text-[#B30022] underline">
                        {id}
                      </Link>
                    </p>
                  ))}
                  {verdict.unchecked.map((u) => (
                    <p key={u.ruleId} className="text-xs text-[var(--color-muted)]">
                      {t(`pdp.unchecked.${u.ruleId}`, { n: u.value })}
                    </p>
                  ))}
                </div>
              );
            })}
            {specLabels.map((label, i) =>
              row(`spec-${i}`, label, (p) => specs[p.productId]?.[locale].find((s) => s.label === label)?.value ?? "—")
            )}
            {row("bundle", t("compare.bundle"), (p) => (
              <Button
                type="button"
                variant={bundle.has(p.productId) ? "secondary" : "primary"}
                className="min-h-[44px] w-full px-1 text-xs"
                aria-pressed={bundle.has(p.productId)}
                disabled={bundle.blocked(p.productId)}
                onClick={() => bundle.toggle(p.productId)}
              >
                {bundle.has(p.productId) ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                {t(bundle.has(p.productId) ? "compare.added" : "compare.add")}
                <span className="sr-only"> {p.productName}</span>
              </Button>
            ))}
          </tbody>
        </table>
      </div>
      {Object.values(specs).some((s) => s === null) && (
        <p role="alert" className="text-xs text-[var(--color-warning)]">{t("products.contentError")}</p>
      )}
      <p className="text-xs text-[var(--color-muted)]" aria-live="polite">{bundle.notice}</p>
      {bundle.picks.length > 0 && (
        <Button type="button" size="lg" className="text-base" onClick={bundle.getPrice}>
          {t("products.getPrice", { n: bundle.picks.length })}
        </Button>
      )}
    </div>
  );
}
