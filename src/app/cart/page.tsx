import type { Metadata } from "next";
import { CartScreen } from "@/components/cart/CartScreen";
import { getProductMidPrice } from "@/domain/catalogue";
import { evaluate } from "@/domain/eligibility";
import { sortListing } from "@/domain/listing";
import { GUEST_FLOOR_PROFILE } from "@/domain/productPage";
import { getCatalogue } from "@/server/data";
import { DEMAND_SEGMENTS, getPopularity } from "@/server/demandSignal";

export const metadata: Metadata = { title: "Cart" };

const POPULAR_SHOWN = 4;

/** The empty cart's suggestions: most ordered first, only what a business without a GSTIN can order. */
async function popularProducts() {
  const bySegment = await Promise.all(DEMAND_SEGMENTS.map((s) => getPopularity(s)));
  const totals: Record<string, number> = {};
  for (const counts of bySegment) for (const [id, n] of Object.entries(counts)) totals[id] = (totals[id] ?? 0) + n;
  const open = getCatalogue().filter((p) => evaluate(p, GUEST_FLOOR_PROFILE, { checkDependencies: false }).eligible);
  return {
    popularIsCounted: Object.values(totals).some((n) => n > 0),
    popular: sortListing(open, "popular", { todayCounts: totals })
      .slice(0, POPULAR_SHOWN)
      .map((p) => ({ productId: p.productId, productName: p.productName, unit: p.unit, unitPriceInr: getProductMidPrice(p) })),
  };
}

export default async function CartPage() {
  return <CartScreen {...await popularProducts()} />;
}
