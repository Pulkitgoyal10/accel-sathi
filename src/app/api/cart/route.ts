import { type NextRequest } from "next/server";
import { cartRequestSchema } from "@/lib/cartContract";
import { clearGuestCookie, setGuestCookie } from "@/server/cart/guestStore";
import { handleCart } from "@/server/cart/service";
import { logSafe } from "@/server/logSafe";
import { jsonResponse, validateRequest } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reads and changes the caller's own cart. Prices are recomputed here; none is ever accepted. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, cartRequestSchema, "cart");
  if (!v.ok) return v.response;
  try {
    const result = await handleCart(request, v.data);
    if (!result.ok) return jsonResponse({ ok: false, code: result.code }, result.status);
    const response = jsonResponse(result.view);
    if (result.cookie && "set" in result.cookie) setGuestCookie(response, result.cookie.set);
    else if (result.cookie) clearGuestCookie(response);
    return response;
  } catch (error) {
    logSafe.error("Cart request failed", error);
    return jsonResponse({ ok: false, code: "UNAVAILABLE" }, 503);
  }
}
