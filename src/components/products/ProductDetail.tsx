"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Accordion from "@radix-ui/react-accordion";
import { AlertTriangle, ArrowLeft, Check, ChevronDown, CircleHelp, MessageCircle, Plus, Star, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import { getProductMidPrice, type Product } from "@/domain/catalogue";
import type { BusinessProfile } from "@/domain/eligibility";
import { boughtTogether, failedRuleIds, installEstimate, productVerdict, type ProductVerdict } from "@/domain/productPage";
import type { Locale } from "@/lib/i18n";
import { fallbackImages, ratingSummary, type DetailContent } from "@/lib/productDetail";
import { readSavedProfile } from "@/lib/savedProfile";
import { ProductGallery } from "./ProductGallery";
import { categoryKey, unitKey } from "./labels";
import { useBundlePicks } from "./useBundlePicks";

const inr = new Intl.NumberFormat("en-IN");
const money = (n: number) => `₹${inr.format(n)}`;

interface ProductDetailProps {
  product: Product;
  catalogue: Product[];
  /** null when the content store could not be read. */
  content: Record<Locale, DetailContent> | null;
  popularity: Record<string, Record<string, number>>;
  ordersToday: number;
  /** From ?lang=, so a shared link opens in that language. */
  initialLocale?: Locale;
}

function RuleLink({ id }: { id: string }) {
  return (
    <Link
      href={`/trust#rule-${id}`}
      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg font-mono text-xs font-bold text-[#B30022] underline underline-offset-2"
    >
      {id}
    </Link>
  );
}

/** "(R_XXX)" that never breaks apart. */
function RuleRef({ id }: { id: string }) {
  return (
    <span className="whitespace-nowrap">
      (<RuleLink id={id} />)
    </span>
  );
}

function VerdictCard({ verdict, catalogue }: { verdict: ProductVerdict; catalogue: Product[] }) {
  const { t } = useLocale();
  const look = {
    works: { box: "border-[#0d6347] bg-[#E6F4EF]", icon: <Check className="h-5 w-5 text-[#0d6347]" aria-hidden="true" /> },
    depends: { box: "border-[var(--color-warning)] bg-[#FEF3C7]", icon: <CircleHelp className="h-5 w-5 text-[var(--color-warning)]" aria-hidden="true" /> },
    blocked: { box: "border-[var(--color-danger)] bg-[#FDECEA]", icon: <XCircle className="h-5 w-5 text-[var(--color-danger)]" aria-hidden="true" /> },
  }[verdict.status];
  const failed = failedRuleIds(verdict);
  const shown = failed.length > 0 ? verdict.reasons.filter((r) => !r.passed) : verdict.reasons;
  const names = verdict.requiresOneOf.map((id) => catalogue.find((p) => p.productId === id)?.productName ?? id);

  return (
    <section className={`space-y-1 rounded-[var(--radius-card)] border p-4 ${look.box}`} data-testid="verdict" data-status={verdict.status}>
      <h2 className="flex items-center gap-2 text-base font-extrabold text-[var(--color-ink)]">
        {look.icon}
        <span>
          {t("pdp.worksForYou")} {t(`pdp.status.${verdict.status}`)}
        </span>
      </h2>
      <ul className="space-y-0.5">
        {shown.map((r) => (
          <li key={r.ruleId} className="text-sm text-[var(--color-ink)]">
            <span className="block">
              <span className="font-semibold">{t(`pdp.rule.${r.ruleId}.${r.passed ? "pass" : "fail"}`)}</span> <RuleRef id={r.ruleId} />
            </span>
            {/* The rule's own words (the rule registry is written in English). */}
            <span className="block text-xs text-[var(--color-muted)]" lang="en">
              {r.message}
            </span>
          </li>
        ))}
        {verdict.unchecked.map((u) => (
          <li key={u.ruleId} className="text-sm text-[var(--color-ink)]">
            <AlertTriangle className="mr-1 inline h-4 w-4 text-[var(--color-warning)]" aria-hidden="true" />
            {t(`pdp.unchecked.${u.ruleId}`, { n: u.value })} <RuleRef id={u.ruleId} />
          </li>
        ))}
        {names.length > 0 && (
          <li className="text-sm text-[var(--color-ink)]">
            {t("pdp.needsOneOf", { names: names.join(", ") })} <RuleRef id="R_DEP" />
          </li>
        )}
      </ul>
      <p className="text-xs text-[var(--color-muted)]">{t(verdict.basis === "saved" ? "pdp.basisSaved" : "pdp.basisGuest")}</p>
    </section>
  );
}

function Stars({ rating }: { rating: number }) {
  const { t } = useLocale();
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={t("pdp.starsLabel", { n: rating })}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`h-4 w-4 ${i <= rating ? "fill-[#B7791F] text-[#B7791F]" : "text-[var(--color-border)]"}`} aria-hidden="true" />
      ))}
    </span>
  );
}

export function ProductDetail({ product, catalogue, content, popularity, ordersToday, initialLocale }: ProductDetailProps) {
  const { t, locale, setLocale } = useLocale();
  const router = useRouter();
  const bundle = useBundlePicks(catalogue);
  const [savedProfile, setSavedProfile] = useState<BusinessProfile | undefined>(undefined);

  useEffect(() => setSavedProfile(readSavedProfile()), []);
  useEffect(() => {
    if (initialLocale) setLocale(initialLocale);
    // Only when the link's language changes, so the language switch keeps working afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLocale]);

  const copy = content?.[locale];
  const images = copy?.images.length ? copy.images : fallbackImages(product);
  const verdict = useMemo(() => productVerdict(product, savedProfile), [product, savedProfile]);
  const demand = useMemo(() => {
    if (savedProfile?.segment) return popularity[savedProfile.segment] ?? {};
    const total: Record<string, number> = {};
    for (const counts of Object.values(popularity)) for (const [id, n] of Object.entries(counts)) total[id] = (total[id] ?? 0) + n;
    return total;
  }, [popularity, savedProfile]);
  const companions = useMemo(
    () => boughtTogether(product, catalogue, savedProfile, demand),
    [product, catalogue, savedProfile, demand]
  );
  const days = installEstimate(product);
  const reviews = copy ? ratingSummary(copy.reviews) : null;
  const price = money(getProductMidPrice(product));
  const added = bundle.has(product.productId);

  const addButton = (testId: string) => (
    <Button
      type="button"
      variant={added ? "secondary" : "primary"}
      className="w-full min-h-[44px] text-sm"
      aria-pressed={added}
      disabled={bundle.blocked(product.productId)}
      onClick={() => bundle.toggle(product.productId)}
      data-testid={testId}
    >
      {added ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
      {added ? t("products.added") : t("products.add")}
    </Button>
  );
  const getPriceButton = bundle.picks.length > 0 && (
    <Button type="button" variant="outline" className="w-full min-h-[44px] text-sm" onClick={bundle.getPrice}>
      {t("products.getPrice", { n: bundle.picks.length })}
    </Button>
  );

  return (
    <div className="container max-w-5xl space-y-5 py-4 pb-44 sm:pb-10">
      <Link href="/products" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#B30022]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t("pdp.back")}
      </Link>

      {!content && (
        <p role="alert" className="rounded-xl border border-[var(--color-warning)] bg-[#FEF3C7] p-3 text-sm text-[var(--color-warning)]">
          {t("products.contentError")}{" "}
          <button type="button" className="min-h-[44px] font-bold underline" onClick={() => router.refresh()}>
            {t("general.try_again")}
          </button>
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0">
          <ProductGallery images={images} productName={product.productName} />
        </div>

        <div className="min-w-0 space-y-3">
          <p className="text-xs font-medium text-[var(--color-muted)]">{t(categoryKey(product.category))}</p>
          <h1 className="text-2xl font-extrabold text-[var(--color-ink)] sm:text-3xl">{product.productName}</h1>
          {copy && <p className="text-base text-[var(--color-muted)]">{copy.headline}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Pill variant="simulated">{t("products.demoData")}</Pill>
          </div>

          <div>
            <p className="text-[var(--color-ink)]">
              <strong className="text-3xl" data-testid="pdp-price">
                {price}
              </strong>
              <span>{t("general.per_month")}</span>
              <span className="text-sm text-[var(--color-muted)]"> · {t(unitKey(product.unit))}</span>
            </p>
            <p className="text-sm text-[var(--color-ink)]" data-testid="pdp-setup">
              {product.oneTimeSetupInr > 0
                ? t("pdp.setupFee", { amount: money(product.oneTimeSetupInr) })
                : t("pdp.noSetupFee")}
            </p>
            <p className="text-xs text-[var(--color-muted)]">
              {t("pdp.priceNote", { low: money(product.priceMinInrPerMonth), high: money(product.priceMaxInrPerMonth) })}
            </p>
            <p className="mt-1 text-sm text-[var(--color-muted)]" data-testid="pdp-install">
              {t("pdp.installRange", { min: days.min, max: days.max })}
            </p>
            {ordersToday > 0 && <p className="text-xs font-semibold text-[#9B001D]">{t("products.ordersToday", { n: ordersToday })}</p>}
          </div>

          <div className="hidden space-y-2 sm:block">
            {addButton("add-inline")}
            {getPriceButton}
          </div>

          <VerdictCard verdict={verdict} catalogue={catalogue} />

          {/* Wired to the Ask Sathi agent in V6c. */}
          <Button type="button" variant="outline" className="w-full min-h-[44px] text-sm" disabled data-testid="ask-sathi">
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {t("pdp.askSathi")}
          </Button>
        </div>
      </div>

      {copy && (
        <>
          <Card className="space-y-3">
            <h2 className="text-lg font-bold">{t("pdp.highlights")}</h2>
            <ul className="space-y-1.5">
              {copy.highlights.map((h) => (
                <li key={h} className="flex gap-2 text-sm">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0d6347]" aria-hidden="true" />
                  {h}
                </li>
              ))}
            </ul>
            <p className="text-sm leading-relaxed text-[var(--color-muted)]">{copy.description}</p>
          </Card>

          <Card className="space-y-2">
            <h2 className="text-lg font-bold">{t("pdp.specs")}</h2>
            <table className="w-full table-fixed text-left text-sm">
              <tbody>
                {copy.specs.map((s) => (
                  <tr key={s.label} className="border-b border-[var(--color-border)] align-top last:border-0">
                    <th scope="row" className="w-2/5 py-2 pr-3 font-semibold break-words">
                      {s.label}
                    </th>
                    <td className="py-2 break-words text-[var(--color-muted)]">{s.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}

      <section className="space-y-2" data-testid="bought-together" aria-labelledby="together-title">
        <h2 id="together-title" className="text-lg font-bold">
          {t("pdp.together")}
        </h2>
        <p className="text-xs text-[var(--color-muted)]">{t(savedProfile ? "pdp.togetherSaved" : "pdp.togetherGuest")}</p>
        {companions.length === 0 ? (
          <Card className="text-sm text-[var(--color-muted)]">{t("pdp.togetherEmpty")}</Card>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-3">
            {companions.map((c) => (
              <li key={c.productId} data-testid="companion" data-product-id={c.productId}>
                <Card padding="sm" className="flex h-full flex-col gap-2">
                  <Link href={`/products/${c.productId}`} className="inline-flex min-h-[44px] items-center text-sm font-bold underline underline-offset-2">
                    {c.productName}
                  </Link>
                  <p className="text-xs text-[var(--color-muted)]">{t(c.relation === "base" ? "pdp.relationBase" : "pdp.relationAddon")}</p>
                  <p className="text-sm">
                    <strong>{money(c.unitPriceInr)}</strong>
                    {t("general.per_month")} · {t(unitKey(c.unit))}
                  </p>
                  {c.alsoAdds && (
                    <p className="rounded-lg bg-[#FEF3C7] p-2 text-xs text-[var(--color-warning)]" data-testid="also-adds">
                      {t("pdp.alsoAdds", { name: c.alsoAdds.productName, price: money(c.alsoAdds.unitPriceInr) })}{" "}
                      {t(unitKey(c.alsoAdds.unit))}
                    </p>
                  )}
                  <Button
                    type="button"
                    variant={bundle.has(c.productId) ? "secondary" : "outline"}
                    className="mt-auto w-full min-h-[44px] text-sm"
                    aria-pressed={bundle.has(c.productId)}
                    disabled={bundle.blocked(c.productId)}
                    onClick={() => bundle.toggle(c.productId)}
                  >
                    {bundle.has(c.productId) ? t("products.added") : t("products.add")}
                    <span className="sr-only"> {c.productName}</span>
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {copy && (
        <>
          <Card className="space-y-1">
            <h2 className="text-lg font-bold">{t("pdp.faq")}</h2>
            <Accordion.Root type="single" collapsible>
              {copy.faqs.map((f, i) => (
                <Accordion.Item key={f.q} value={`faq-${i}`} className="border-b border-[var(--color-border)] last:border-0">
                  <Accordion.Header>
                    <Accordion.Trigger className="group flex min-h-[44px] w-full items-center justify-between gap-3 py-2 text-left text-sm font-semibold">
                      {f.q}
                      <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
                    </Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="pb-3 text-sm leading-relaxed text-[var(--color-muted)]">{f.a}</Accordion.Content>
                </Accordion.Item>
              ))}
            </Accordion.Root>
          </Card>

          {reviews && reviews.total > 0 && (
            <Card className="space-y-3" data-testid="reviews">
              <h2 className="text-lg font-bold">{t("pdp.reviews")}</h2>
              <p className="text-xs text-[var(--color-muted)]">{t("pdp.reviewsNote")}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <p className="text-3xl font-extrabold" data-testid="rating-average">
                  {reviews.average.toFixed(1)}
                </p>
                <p className="text-sm text-[var(--color-muted)]">{t("pdp.ratingSummary", { n: reviews.total })}</p>
              </div>
              <ul className="space-y-1">
                {reviews.counts.map((c) => (
                  <li key={c.stars} className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
                    <span className="w-16">{t("pdp.starsLabel", { n: c.stars })}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--color-border)]" aria-hidden="true">
                      <span className="block h-full bg-[#B7791F]" style={{ width: `${(c.n / reviews.total) * 100}%` }} />
                    </span>
                    <span className="w-4 text-right">{c.n}</span>
                  </li>
                ))}
              </ul>
              <ul className="space-y-3">
                {copy.reviews.map((r, i) => (
                  <li key={i} className="border-t border-[var(--color-border)] pt-3">
                    <Stars rating={r.rating} />
                    <p className="text-sm">{r.text}</p>
                    <p className="text-xs text-[var(--color-muted)]">
                      {r.author} · {t("pdp.sample")}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {bundle.notice && (
        <p className="hidden text-xs text-[var(--color-muted)] sm:block" aria-live="polite">
          {bundle.notice}
        </p>
      )}

      {/* Phones: price and the main action stay in reach. */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 space-y-2 border-t border-[var(--color-border)] bg-white px-4 pt-2 shadow-lg sm:hidden"
        style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom))" }}
        data-testid="sticky-bar"
      >
        {bundle.notice && (
          <p className="text-xs text-[var(--color-muted)]" aria-live="polite">
            {bundle.notice}
          </p>
        )}
        <div className="flex items-center gap-3">
          <p className="shrink-0 leading-tight">
            <strong className="text-lg">{price}</strong>
            <span className="block text-xs text-[var(--color-muted)]">{t("general.per_month")}</span>
          </p>
          <div className="min-w-0 flex-1">{addButton("add-sticky")}</div>
        </div>
        {getPriceButton}
      </div>
    </div>
  );
}
