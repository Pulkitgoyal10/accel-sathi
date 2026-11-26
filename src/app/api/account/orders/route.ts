import { type NextRequest } from "next/server";
import { orderListResponseSchema } from "@/lib/paymentContract";
import { readLimit } from "@/server/account/readRoute";
import { requireAccount } from "@/server/auth/session";
import { getProductById } from "@/server/data";
import { logSafe } from "@/server/logSafe";
import { jsonResponse } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const indiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const SHOWN = 50;

/** This account's orders, newest first. */
export async function GET(request: NextRequest) {
  const limited = await readLimit(request);
  if (limited) return limited;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    const orders = (await account.mine.orders()).slice(0, SHOWN);
    const items = await account.mine.orderChildren();
    return jsonResponse(
      orderListResponseSchema.parse({
        ok: true,
        orders: orders.map((o) => ({
          id: o.id,
          status: o.status,
          totalInr: o.totalPaise / 100,
          placedOn: indiaDay.format(o.createdAt),
          items: items.items.filter((i) => i.orderId === o.id).map((i) => getProductById(i.productId)?.productName ?? i.productId),
          demo: o.source === "seed",
        })),
      })
    );
  } catch (error) {
    logSafe.error("Listing orders failed", error);
    return jsonResponse({ ok: false, code: "ACCOUNT_UNAVAILABLE" }, 503);
  }
}
