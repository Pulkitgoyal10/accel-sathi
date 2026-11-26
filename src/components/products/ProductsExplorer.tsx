"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import { splitByGstin } from "@/domain/browse";
import type { Product } from "@/domain/catalogue";
import type { BusinessProfile } from "@/domain/eligibility";
import {
  addPick,
  filterListing,
  fitsBusiness,
  INSTALL_LIMITS,
  listingCategories,
  MAX_PICKS,
  NO_FILTERS,
  SORT_KEYS,
  sortListing,
  type ListingFilters,
  type PriceBand,
  type SortKey,
} from "@/domain/listing";
import { readBrowsePicks, saveBrowsePicks, startJourneyWithPicks } from "@/lib/browsePick";
import { clearJourneyStorage, hasStoredOrder } from "@/lib/journeyStorage";
import type { ListingExtras } from "@/lib/productListing";
import { buildSearchIndex, SEARCH_SUGGESTIONS, searchProducts } from "@/lib/productSearch";
import { readSavedProfile } from "@/lib/savedProfile";
import { translations } from "@/lib/i18n";
import { ProductCard } from "./ProductCard";
import { categoryKey, SEGMENT_KEYS } from "./labels";

const MAX_COMPARE = 3;
const SEGMENTS = Object.keys(SEGMENT_KEYS) as (keyof typeof SEGMENT_KEYS)[];

interface ProductsExplorerProps {
  products: Product[];
  extras: ListingExtras;
  contentFailed: boolean;
  todayCounts: Record<string, number>;
  popularity: Record<string, Record<string, number>>;
  /** ?nogstin=1 or 0. Without it the filter is on for guests and off with an active GSTIN. */
  noGstinParam?: "1" | "0";
}

const chip =
  "min-h-[44px] shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-brand)]";
const chipOn = "border-[var(--color-brand)] bg-[var(--color-brand-tint)] text-[#9B001D]";
const chipOff = "border-[var(--color-border)] bg-white text-[var(--color-ink)]";
const select =
  "min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-white px-3 text-base text-[var(--color-ink)]";

export function ProductsExplorer({ products, extras, contentFailed, todayCounts, popularity, noGstinParam }: ProductsExplorerProps) {
  const { t, locale } = useLocale();
  const router = useRouter();

  const [filters, setFilters] = useState<ListingFilters>({ ...NO_FILTERS, noGstinOnly: noGstinParam !== "0" });
  const [sort, setSort] = useState<SortKey>("fit");
  const [query, setQuery] = useState("");
  const [savedProfile, setSavedProfile] = useState<BusinessProfile | undefined>(undefined);
  const [picks, setPicks] = useState<string[]>([]);
  const [compare, setCompare] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  const byId = useMemo(() => new Map(products.map((p) => [p.productId, p])), [products]);

  // Tab-only state is read after mount, so the server and first client render agree.
  useEffect(() => {
    const profile = readSavedProfile();
    setSavedProfile(profile);
    setPicks(readBrowsePicks().map((p) => p.productId).filter((id) => byId.has(id)));
    if (noGstinParam === undefined && profile?.hasGstin && profile.gstinStatus === "Active") {
      setFilters((f) => ({ ...f, noGstinOnly: false }));
    }
  }, [byId, noGstinParam]);

  // R_GSTIN's own reason, per product that needs a GSTIN.
  const gstinReasons = useMemo(
    () => new Map(splitByGstin(products).needGstin.map((p) => [p.productId, `${p.gstinRuleId}: ${p.gstinReason}`])),
    [products]
  );
  const categories = useMemo(() => listingCategories(products), [products]);

  const searchIndex = useMemo(
    () =>
      buildSearchIndex(
        products.map((p) => ({
          productId: p.productId,
          name: p.productName,
          highlights: extras[p.productId]?.content?.[locale].highlights ?? [p.description],
          category: translations[locale][categoryKey(p.category)] ?? p.category,
        }))
      ),
    [products, extras, locale]
  );
  const matches = useMemo(() => searchProducts(searchIndex, query), [searchIndex, query]);

  const segment = filters.fitSegment ?? savedProfile?.segment;
  const visible = useMemo(() => {
    const filtered = filterListing(products, filters, savedProfile);
    if (matches !== null) {
      // While searching, the best match comes first.
      const kept = new Set(filtered.map((p) => p.productId));
      return matches.filter((id) => kept.has(id)).map((id) => byId.get(id)!);
    }
    return sortListing(filtered, sort, {
      segment,
      segmentPopularity: segment ? popularity[segment] : undefined,
      todayCounts,
    });
  }, [products, filters, savedProfile, matches, sort, segment, popularity, todayCounts, byId]);

  const hiddenByFilters = matches === null ? 0 : matches.length - visible.length;
  const anyOrdersToday = Object.values(todayCounts).some((n) => n > 0);

  const update = (patch: Partial<ListingFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const clearFilters = () => setFilters(NO_FILTERS);

  function storePicks(next: string[]) {
    setPicks(next);
    saveBrowsePicks(next.map((id) => ({ productId: id, productName: byId.get(id)!.productName })));
  }

  function togglePick(product: Product) {
    if (picks.includes(product.productId)) {
      storePicks(picks.filter((id) => id !== product.productId));
      setNotice("");
      return;
    }
    const next = addPick(picks, product.productId, products);
    const replaced = picks.find((id) => !next.includes(id));
    setNotice(
      replaced ? t("products.replaced", { new: product.productName, old: byId.get(replaced)!.productName }) : ""
    );
    storePicks(next);
  }

  const toggleCompare = (id: string) =>
    setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < MAX_COMPARE ? [...c, id] : c));

  function getPrice() {
    const chosen = picks.map((id) => ({ productId: id, productName: byId.get(id)!.productName }));
    // After an order the old journey is locked, so a new bundle starts clean.
    if (hasStoredOrder()) clearJourneyStorage();
    startJourneyWithPicks(chosen);
    router.push("/journey");
  }

  const barOpen = picks.length > 0 || compare.length > 0;

  return (
    <div className={`container max-w-5xl space-y-4 py-5 ${barOpen ? "pb-48" : "pb-10"}`}>
      <header className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)]">{t("products.title")}</h1>
        <p className="text-sm text-[var(--color-muted)] leading-relaxed">{t("products.intro")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Pill variant="simulated">{t("products.demoData")}</Pill>
          <span className="text-xs text-[var(--color-muted)]">{t("products.photoNote")}</span>
        </div>
      </header>

      {contentFailed && (
        <p role="alert" className="rounded-xl border border-[var(--color-warning)] bg-[#FEF3C7] p-3 text-sm text-[var(--color-warning)]">
          {t("products.contentError")}{" "}
          <button type="button" className="min-h-[44px] font-bold underline" onClick={() => router.refresh()}>
            {t("general.try_again")}
          </button>
        </p>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" aria-hidden="true" />
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={80}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("products.searchPlaceholder")}
          aria-label={t("products.searchLabel")}
          className="min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-white pl-9 pr-3 text-base"
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label={t("products.categoriesLabel")}>
        {[null, ...categories].map((c) => (
          <button
            key={c ?? "all"}
            type="button"
            aria-pressed={filters.category === c}
            className={`${chip} ${filters.category === c ? chipOn : chipOff}`}
            onClick={() => update({ category: c })}
          >
            {c === null ? t("products.allCategories") : t(categoryKey(c))}
          </button>
        ))}
      </div>

      <Card padding="sm" className="space-y-3">
        <button
          type="button"
          aria-pressed={filters.noGstinOnly}
          className={`${chip} ${filters.noGstinOnly ? chipOn : chipOff}`}
          onClick={() => update({ noGstinOnly: !filters.noGstinOnly })}
          data-testid="filter-nogstin"
        >
          {filters.noGstinOnly ? "✓ " : ""}
          {t("browse.noGstin")}
        </button>

        <div role="group" aria-labelledby="fit-label" className="space-y-1.5">
          <p id="fit-label" className="text-sm font-bold text-[var(--color-ink)]">
            {t("products.fitsLabel")}
            {savedProfile && <span className="font-normal text-[var(--color-muted)]"> · {t("products.fromAnswers")}</span>}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {SEGMENTS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={filters.fitSegment === s}
                className={`${chip} !rounded-xl ${filters.fitSegment === s ? chipOn : chipOff}`}
                onClick={() => update({ fitSegment: filters.fitSegment === s ? null : s })}
                data-testid={`fit-${s}`}
              >
                {t(SEGMENT_KEYS[s])}
                {savedProfile?.segment === s ? " •" : ""}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <label className="text-xs font-semibold text-[var(--color-muted)]">
            {t("products.installLabel")}
            <select
              className={select}
              value={filters.maxInstallDays ?? ""}
              onChange={(e) => update({ maxInstallDays: e.target.value ? Number(e.target.value) : null })}
              data-testid="filter-install"
            >
              <option value="">{t("products.any")}</option>
              {INSTALL_LIMITS.map((n) => (
                <option key={n} value={n}>
                  {t("products.withinDays", { n })}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-[var(--color-muted)]">
            {t("products.priceLabel")}
            <select
              className={select}
              value={filters.priceBand ?? ""}
              onChange={(e) => update({ priceBand: (e.target.value || null) as PriceBand | null })}
              data-testid="filter-price"
            >
              <option value="">{t("products.any")}</option>
              <option value="under500">{t("products.priceUnder500")}</option>
              <option value="500to2000">{t("products.price500to2000")}</option>
              <option value="from2000">{t("products.priceFrom2000")}</option>
            </select>
          </label>
          <label className="col-span-2 text-xs font-semibold text-[var(--color-muted)] sm:col-span-1">
            {t("products.sortLabel")}
            <select
              className={select}
              value={sort}
              disabled={matches !== null}
              onChange={(e) => setSort(e.target.value as SortKey)}
              data-testid="sort"
            >
              {SORT_KEYS.map((k) => (
                <option key={k} value={k}>
                  {t(`products.sort.${k}`)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {matches !== null ? (
          <p className="text-xs text-[var(--color-muted)]">{t("products.searchSortNote")}</p>
        ) : sort === "fit" ? (
          <p className="text-xs text-[var(--color-muted)]">
            {segment ? t("products.fitNote", { segment: t(SEGMENT_KEYS[segment as keyof typeof SEGMENT_KEYS]) }) : t("products.fitNoteNoSegment")}
          </p>
        ) : sort === "popular" && !anyOrdersToday ? (
          <p className="text-xs text-[var(--color-muted)]">{t("products.noOrdersToday")}</p>
        ) : null}
      </Card>

      <div className="space-y-1">
        <p className="text-sm font-semibold text-[var(--color-ink)]" data-testid="products-count" aria-live="polite">
          {t("products.count", { n: visible.length, total: products.length })}
        </p>
        <p className="text-xs text-[var(--color-muted)]">{t("products.priceNote")}</p>
        {hiddenByFilters > 0 && (
          <p className="text-xs text-[var(--color-muted)]">
            {t("products.hiddenByFilters", { n: hiddenByFilters })}{" "}
            <button type="button" className="min-h-[44px] font-bold text-[#B30022] underline" onClick={clearFilters}>
              {t("products.clearFilters")}
            </button>
          </p>
        )}
      </div>

      {visible.length === 0 ? (
        <Card className="space-y-3 text-center" data-testid="products-empty">
          <p className="text-sm text-[var(--color-ink)]">{t("products.empty")}</p>
          <p className="text-xs text-[var(--color-muted)]">{t("products.try")}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {SEARCH_SUGGESTIONS[locale].map((s) => (
              <button key={s} type="button" className={`${chip} ${chipOff}`} onClick={() => setQuery(s)}>
                {s}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px] text-sm"
            onClick={() => {
              setQuery("");
              clearFilters();
            }}
          >
            {t("products.showAll")}
          </Button>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((p, i) => {
            const picked = picks.includes(p.productId);
            return (
              <li key={p.productId}>
                <ProductCard
                  product={p}
                  extra={extras[p.productId]}
                  gstinReason={gstinReasons.get(p.productId)}
                  fitsChosenBusiness={!!segment && fitsBusiness(p, segment, savedProfile)}
                  ordersToday={todayCounts[p.productId] ?? 0}
                  picked={picked}
                  // Full only blocks products that would not replace a pick in their own slot.
                  pickDisabled={!picked && !addPick(picks, p.productId, products).includes(p.productId)}
                  compared={compare.includes(p.productId)}
                  compareDisabled={!compare.includes(p.productId) && compare.length >= MAX_COMPARE}
                  onTogglePick={() => togglePick(p)}
                  onToggleCompare={() => toggleCompare(p.productId)}
                  priority={i < 2}
                />
              </li>
            );
          })}
        </ul>
      )}

      {barOpen && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border)] bg-white px-4 pt-3 shadow-lg"
          style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
          data-testid="bundle-bar"
        >
          <div className="mx-auto max-w-5xl space-y-2">
            <p className="text-xs text-[var(--color-muted)]" aria-live="polite">
              {notice}
              {picks.length >= MAX_PICKS ? ` ${t("products.full", { n: MAX_PICKS })}` : ""}
            </p>
            {compare.length > 0 && (
              <p className="flex items-center justify-between gap-2 text-xs text-[var(--color-ink)]">
                <span>{t("products.compareCount", { n: compare.length, max: MAX_COMPARE })}</span>
                <button
                  type="button"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center"
                  onClick={() => setCompare([])}
                  aria-label={t("products.clearCompare")}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </p>
            )}
            {picks.length > 0 && (
              <Button type="button" size="lg" className="text-base" onClick={getPrice}>
                {t("products.getPrice", { n: picks.length })}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
