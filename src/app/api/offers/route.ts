import { type NextRequest } from "next/server";
import { priceCart } from "@/domain/cart";
import { evaluateOffers } from "@/domain/offers";
import { GUEST_FLOOR_PROFILE } from "@/domain/productPage";
import { offersRequestSchema, offersResponseSchema } from "@/lib/offersContract";
import { getCatalogue, getProductById } from "@/server/data";
import { getTodayCounts } from "@/server/demandSignal";
import { logSafe } from "@/server/logSafe";
import { getOffers } from "@/server/offers";
import { SIGNED_PRICE_MODE } from "@/server/quoteIntegrity";
import { jsonResponse, validateRequest } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Campaign dates are set around DEMO_TODAY, like all the demo data. */
const demoNow = () => new Date(`${process.env.DEMO_TODAY ?? "2026-07-15"}T00:00:00Z`);

/** The offers that apply to these products. Reads only; it changes no price. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, offersRequestSchema, "cart");
  if (!v.ok) return v.response;
  try {
    const profile = v.data.profile ?? GUEST_FLOOR_PROFILE;
    const priced = priceCart(v.data.productIds, profile, getCatalogue(), SIGNED_PRICE_MODE);
    if (!priced || priced.bundle.items.length === 0) return jsonResponse({ ok: true, offers: [], pickedToday: [] });
    const [campaigns, today] = await Promise.all([getOffers(), getTodayCounts()]);
    return jsonResponse(
      offersResponseSchema.parse({
        ok: true,
        offers: evaluateOffers(campaigns, {
          profile,
          items: priced.bundle.items.map((i) => ({ productId: i.productId, category: i.category })),
          quote: priced.quote,
          maxTypicalInstallDays: priced.bundle.maxTypicalInstallDays,
          now: demoNow(),
        }),
        pickedToday: priced.bundle.items.flatMap((i) => {
          const count = today[i.productId] ?? 0;
          return count > 0 ? [{ productId: i.productId, productName: getProductById(i.productId)?.productName ?? i.productId, count }] : [];
        }),
      })
    );
  } catch (error) {
    logSafe.error("Working out offers failed", error);
    return jsonResponse({ ok: false, code: "OFFERS_UNAVAILABLE" }, 503);
  }
}
