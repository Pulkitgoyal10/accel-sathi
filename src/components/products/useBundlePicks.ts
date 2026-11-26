"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/context/LocaleContext";
import type { Product } from "@/domain/catalogue";
import { addPick, MAX_PICKS } from "@/domain/listing";
import { PICKS_EVENT, readBrowsePicks, saveBrowsePicks } from "@/lib/browsePick";
import { beginPriceJourney } from "@/lib/journeyStorage";

/** The bundle a visitor is putting together on the product pages (kept in this tab only). */
export function useBundlePicks(products: Product[]) {
  const { t } = useLocale();
  const router = useRouter();
  const byId = useMemo(() => new Map(products.map((p) => [p.productId, p])), [products]);
  const [picks, setPicks] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  // Read after mount, so the server and first client render agree.
  // The cart in the tab bar can change them too.
  useEffect(() => {
    const sync = () => setPicks(readBrowsePicks().map((p) => p.productId).filter((id) => byId.has(id)));
    sync();
    window.addEventListener(PICKS_EVENT, sync);
    return () => window.removeEventListener(PICKS_EVENT, sync);
  }, [byId]);

  const named = (ids: readonly string[]) => ids.map((id) => ({ productId: id, productName: byId.get(id)!.productName }));

  function store(next: string[]) {
    setPicks(next);
    saveBrowsePicks(named(next));
  }

  function toggle(productId: string) {
    if (picks.includes(productId)) {
      store(picks.filter((id) => id !== productId));
      setNotice("");
      return;
    }
    const next = addPick(picks, productId, products);
    const replaced = picks.find((id) => !next.includes(id));
    setNotice(
      replaced ? t("products.replaced", { new: byId.get(productId)!.productName, old: byId.get(replaced)!.productName }) : ""
    );
    store(next);
  }

  return {
    picks,
    notice: picks.length >= MAX_PICKS ? `${notice} ${t("products.full", { n: MAX_PICKS })}`.trim() : notice,
    toggle,
    has: (id: string) => picks.includes(id),
    /** Full only blocks products that would not replace a pick in their own slot. */
    blocked: (id: string) => !picks.includes(id) && !addPick(picks, id, products).includes(id),
    getPrice() {
      beginPriceJourney(named(picks));
      router.push("/journey");
    },
  };
}
