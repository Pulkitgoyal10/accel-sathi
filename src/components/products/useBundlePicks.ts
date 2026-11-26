"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/cart/useCart";
import { useLocale } from "@/context/LocaleContext";
import type { Product } from "@/domain/catalogue";
import { addPick, MAX_PICKS } from "@/domain/listing";
import { beginPriceJourney } from "@/lib/journeyStorage";

/** The "Add to bundle" buttons of the product pages. What they add is the cart. */
export function useBundlePicks(products: Product[]) {
  const { t } = useLocale();
  const router = useRouter();
  const byId = useMemo(() => new Map(products.map((p) => [p.productId, p])), [products]);
  const { items, change } = useCart();
  const picks = items.filter((id) => byId.has(id));
  const [notice, setNotice] = useState("");

  const nameOf = (id: string) => byId.get(id)!.productName;

  function toggle(productId: string) {
    const productName = nameOf(productId);
    if (picks.includes(productId)) {
      setNotice("");
      change({ op: "remove", productId, productName });
      return;
    }
    const next = addPick(picks, productId, products);
    const replaces = picks.filter((id) => !next.includes(id));
    setNotice(replaces[0] ? t("products.replaced", { new: productName, old: nameOf(replaces[0]) }) : "");
    change({ op: "add", productId, productName, replaces });
  }

  return {
    picks,
    notice: picks.length >= MAX_PICKS ? `${notice} ${t("products.full", { n: MAX_PICKS })}`.trim() : notice,
    toggle,
    has: (id: string) => picks.includes(id),
    /** Full only blocks products that would not replace a pick in their own slot. */
    blocked: (id: string) => !picks.includes(id) && !addPick(picks, id, products).includes(id),
    getPrice() {
      beginPriceJourney(picks.map((id) => ({ productId: id, productName: nameOf(id) })));
      router.push("/journey");
    },
  };
}
