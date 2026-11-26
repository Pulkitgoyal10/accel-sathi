"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Link2, Lock, Plus, Star } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { getProductMidPrice, type Product } from "@/domain/catalogue";
import type { ListingExtra } from "@/lib/productListing";
import { categoryKey, unitKey } from "./labels";

const inr = new Intl.NumberFormat("en-IN");

interface ProductCardProps {
  product: Product;
  extra: ListingExtra;
  /** "R_GSTIN: <reason>" when the rule excludes a business without a GSTIN. */
  gstinReason?: string;
  /** Set when a business type is chosen and this product targets it. */
  fitsChosenBusiness: boolean;
  ordersToday: number;
  picked: boolean;
  pickDisabled: boolean;
  compared: boolean;
  compareDisabled: boolean;
  onTogglePick: () => void;
  onToggleCompare: () => void;
  priority?: boolean;
}

const badge = "text-[11px] font-semibold rounded-full px-2 py-0.5 inline-flex items-center gap-1";

export function ProductCard(props: ProductCardProps) {
  const { product, extra, gstinReason, picked } = props;
  const { t, locale } = useLocale();
  const highlights = extra.content?.[locale].highlights.slice(0, 2) ?? [];

  return (
    <article
      className="h-full flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-border)] bg-white shadow-sm"
      data-testid="product-card"
      data-product-id={product.productId}
    >
      {/* The photo is a second way in for pointers; the name below is the keyboard and screen reader link. */}
      <div className="relative">
        <Image
          src={extra.image.src}
          alt={product.productName}
          width={800}
          height={533}
          sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw"
          className="w-full h-auto aspect-[3/2] object-cover bg-[var(--color-bg)]"
          priority={props.priority}
          {...(extra.image.blur ? { placeholder: "blur" as const, blurDataURL: extra.image.blur } : {})}
        />
        <Link href={`/products/${product.productId}`} className="absolute inset-0" tabIndex={-1} aria-hidden="true" />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-[11px] font-medium text-[var(--color-muted)]">{t(categoryKey(product.category))}</p>
        <h2 className="text-base font-bold leading-snug text-[var(--color-ink)]">
          <Link href={`/products/${product.productId}`} className="inline-flex min-h-[44px] items-center underline-offset-2 hover:underline">
            {product.productName}
          </Link>
        </h2>

        <div className="flex flex-wrap gap-1.5">
          {gstinReason ? (
            <span className={`${badge} bg-[#FEF3C7] text-[var(--color-warning)]`}>
              <Lock className="w-3 h-3" aria-hidden="true" />
              {t("browse.needsGstin")}
            </span>
          ) : (
            <span className={`${badge} bg-[#E6F4EF] text-[#0d6347]`}>
              <Check className="w-3 h-3" aria-hidden="true" />
              {t("browse.noGstin")}
            </span>
          )}
          {product.requiresOneOf.length > 0 && (
            <span className={`${badge} bg-[var(--color-bg)] text-[var(--color-muted)]`}>
              <Link2 className="w-3 h-3" aria-hidden="true" />
              {t("products.needsBase")}
            </span>
          )}
          {props.fitsChosenBusiness && (
            <span className={`${badge} bg-[var(--color-brand-tint)] text-[#9B001D]`}>
              <Star className="w-3 h-3" aria-hidden="true" />
              {t("products.fitsBadge")}
            </span>
          )}
        </div>

        {gstinReason && <p className="text-[11px] leading-snug text-[var(--color-muted)]">{gstinReason}</p>}

        {highlights.length > 0 && (
          <ul className="list-disc pl-4 text-sm text-[var(--color-muted)] leading-snug">
            {highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )}

        <div className="mt-auto pt-1">
          <p className="text-[var(--color-ink)]">
            <strong className="text-xl" data-testid="product-price">
              ₹{inr.format(getProductMidPrice(product))}
            </strong>
            <span className="text-sm">{t("general.per_month")}</span>
            <span className="text-xs text-[var(--color-muted)]"> · {t(unitKey(product.unit))}</span>
          </p>
          <p className="text-xs text-[var(--color-muted)]">
            {t(product.typicalInstallDays === 1 ? "products.installOneDay" : "products.installEstimate", {
              n: product.typicalInstallDays,
            })}
          </p>
          {props.ordersToday > 0 && (
            <p className="mt-1 text-xs font-semibold text-[#9B001D]" data-testid="orders-today">
              {t("products.ordersToday", { n: props.ordersToday })}
            </p>
          )}
        </div>

        <Button
          type="button"
          variant={picked ? "secondary" : "primary"}
          size="md"
          className="w-full min-h-[44px] text-sm"
          aria-pressed={picked}
          disabled={props.pickDisabled}
          onClick={props.onTogglePick}
        >
          {picked ? <Check className="w-4 h-4" aria-hidden="true" /> : <Plus className="w-4 h-4" aria-hidden="true" />}
          {picked ? t("products.added") : t("products.add")}
        </Button>
        <label
          className={`flex min-h-[44px] items-center gap-2 text-sm text-[var(--color-ink)] ${props.compareDisabled ? "opacity-50" : "cursor-pointer"}`}
        >
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--color-brand)]"
            checked={props.compared}
            disabled={props.compareDisabled}
            onChange={props.onToggleCompare}
          />
          {t("products.compare")}
          <span className="sr-only"> {product.productName}</span>
        </label>
      </div>
    </article>
  );
}
