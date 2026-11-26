import { type NextRequest } from "next/server";
import { checkoutReviewRequestSchema, checkoutReviewResponseSchema } from "@/lib/checkoutContract";
import { requireAccount } from "@/server/auth/session";
import { clearGuestCookie } from "@/server/cart/guestStore";
import { handleCart } from "@/server/cart/service";
import { reviewQuoteToken } from "@/server/orders/review";
import { logSafe } from "@/server/logSafe";
import { jsonResponse, validateRequest } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the checkout page shows: this account's cart priced now, and a signed quote for exactly that. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, checkoutReviewRequestSchema, "cart");
  if (!v.ok) return v.response;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    const [cart, profile] = await Promise.all([
      handleCart(request, { op: "view", profile: v.data.profile }),
      account.mine.businessProfile(),
    ]);
    if (!cart.ok) return jsonResponse({ ok: false, code: cart.code }, cart.status);
    const response = jsonResponse(
      checkoutReviewResponseSchema.parse({
        ok: true,
        cart: cart.view,
        quoteToken: (await reviewQuoteToken(cart.view.items, v.data.profile, v.traceId)) ?? null,
        gstinMasked: profile?.gstinMasked ?? null,
      })
    );
    if (cart.cookie && "clear" in cart.cookie) clearGuestCookie(response);
    return response;
  } catch (error) {
    logSafe.error("Preparing a checkout failed", error);
    return jsonResponse({ ok: false, code: "CHECKOUT_UNAVAILABLE" }, 503);
  }
}
