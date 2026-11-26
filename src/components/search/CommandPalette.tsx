"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { FileText, HelpCircle, Package, Search, X } from "lucide-react";
import { categoryKey } from "@/components/products/labels";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useLocale } from "@/context/LocaleContext";
import { translations, type Locale } from "@/lib/i18n";
import { buildSearchIndex, searchProducts } from "@/lib/productSearch";
import { searchIndexSchema, type SearchIndexData } from "@/lib/searchIndexContract";
import { NAV_LINKS } from "@/lib/navLinks";

const MAX_PRODUCTS = 6;
const MAX_FAQS = 6;

/** Pages the palette offers: the header links plus the ones the header does not show. */
const PAGES: { key: string; href: string }[] = [
  { key: "tabbar.home", href: "/" },
  ...NAV_LINKS,
  { key: "compare.title", href: "/compare" },
  { key: "palette.page.verify", href: "/verify" },
  { key: "palette.page.breakIt", href: "/break-it" },
  { key: "palette.page.apiDocs", href: "/docs/api" },
];

const itemClass =
  "flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm text-[var(--color-ink)] data-[selected=true]:bg-[var(--color-brand-tint)]";
const groupClass =
  "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-[var(--color-muted)]";

const cache = new Map<Locale, SearchIndexData>();
export const _clearPaletteCache = () => cache.clear();

type Load = { state: "loading" } | { state: "ready"; data: SearchIndexData } | { state: "error" };

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [load, setLoad] = useState<Load>({ state: "loading" });

  const fetchIndex = useCallback(async (lang: Locale) => {
    const hit = cache.get(lang);
    if (hit) return setLoad({ state: "ready", data: hit });
    setLoad({ state: "loading" });
    try {
      const res = await fetch(`/api/search-index?lang=${lang}`);
      const data = searchIndexSchema.parse(await res.json());
      if (data.contentAvailable) cache.set(lang, data);
      setLoad({ state: "ready", data });
    } catch {
      setLoad({ state: "error" });
    }
  }, []);

  useEffect(() => {
    if (open) void fetchIndex(locale);
    else setQuery("");
  }, [open, locale, fetchIndex]);

  const data = load.state === "ready" && load.data.lang === locale ? load.data : null;

  const productIndex = useMemo(
    () =>
      buildSearchIndex(
        (data?.products ?? []).map((p) => ({
          productId: p.productId,
          name: p.name,
          highlights: p.highlights,
          category: translations[locale][categoryKey(p.category)] ?? p.category,
        }))
      ),
    [data, locale]
  );
  // Questions use the same index: the question is the name, its answer the highlight.
  const faqIndex = useMemo(
    () =>
      buildSearchIndex(
        (data?.faqs ?? []).map((f, i) => ({ productId: String(i), name: f.q, highlights: [f.a], category: f.productName }))
      ),
    [data]
  );

  const typed = query.trim().length > 0;
  const productHits = typed && data ? (searchProducts(productIndex, query) ?? []).slice(0, MAX_PRODUCTS) : [];
  // The same question is asked about many products; show each wording once.
  const faqHits = useMemo(() => {
    if (!typed || !data) return [];
    const seen = new Set<string>();
    const out: SearchIndexData["faqs"] = [];
    for (const id of searchProducts(faqIndex, query) ?? []) {
      const faq = data.faqs[Number(id)];
      if (seen.has(faq.q)) continue;
      seen.add(faq.q);
      out.push(faq);
      if (out.length === MAX_FAQS) break;
    }
    return out;
  }, [typed, data, faqIndex, query]);

  const needle = query.trim().toLowerCase();
  const pageHits = PAGES.filter(
    (p) => !needle || t(p.key).toLowerCase().includes(needle) || translations.en[p.key]?.toLowerCase().includes(needle)
  );

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };
  const nothing = typed && data !== null && productHits.length + faqHits.length + pageHits.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[4dvh] p-2" aria-describedby={undefined} data-testid="command-palette">
        <DialogTitle className="sr-only">{t("header.search")}</DialogTitle>
        {/* Filtering is ours (synonyms, Hindi and Punjabi), so cmdk only handles the keyboard. */}
        <Command shouldFilter={false} label={t("header.search")} loop>
          <div className="flex items-center gap-2 border-b border-[var(--color-border)] pl-2">
            <Search className="h-4 w-4 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
            <Command.Input
              value={query}
              onValueChange={setQuery}
              maxLength={80}
              placeholder={t("palette.placeholder")}
              className="min-h-[44px] min-w-0 flex-1 bg-transparent text-base outline-none"
            />
            <DialogClose className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--color-muted)]" aria-label={t("tabbar.close")}>
              <X className="h-4 w-4" aria-hidden="true" />
            </DialogClose>
          </div>
          <Command.List className="max-h-[60dvh] overflow-y-auto py-1">
            {load.state === "loading" && <p className="p-3 text-sm text-[var(--color-muted)]">{t("general.loading")}</p>}
            {(load.state === "error" || data?.contentAvailable === false) && (
              <div role="alert" className="p-3 text-sm text-[var(--color-warning)]">
                {t("palette.error")}{" "}
                <button type="button" className="min-h-[44px] font-bold underline" onClick={() => void fetchIndex(locale)}>
                  {t("general.try_again")}
                </button>
              </div>
            )}
            {nothing && <p className="p-3 text-sm text-[var(--color-muted)]">{t("palette.empty")}</p>}

            {productHits.length > 0 && (
              <Command.Group heading={t("palette.products")} className={groupClass}>
                {productHits.map((id) => {
                  const p = data!.products.find((x) => x.productId === id)!;
                  return (
                    <Command.Item key={id} value={`product-${id}`} className={itemClass} onSelect={() => go(`/products/${id}`)}>
                      <Package className="h-4 w-4 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
                      <span className="min-w-0 truncate font-semibold">{p.name}</span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            )}
            {pageHits.length > 0 && (
              <Command.Group heading={t("palette.pages")} className={groupClass}>
                {pageHits.map((p) => (
                  <Command.Item key={p.href} value={`page-${p.href}`} className={itemClass} onSelect={() => go(p.href)}>
                    <FileText className="h-4 w-4 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
                    {t(p.key)}
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            {faqHits.length > 0 && (
              <Command.Group heading={t("palette.faqs")} className={groupClass}>
                {faqHits.map((f, i) => (
                  <Command.Item key={f.q} value={`faq-${i}`} className={itemClass} onSelect={() => go(`/products/${f.productId}`)}>
                    <HelpCircle className="h-4 w-4 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block">{f.q}</span>
                      <span className="block truncate text-xs text-[var(--color-muted)]">{f.productName}</span>
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
