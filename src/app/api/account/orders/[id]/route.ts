import { type NextRequest } from "next/server";
import { verifyPath } from "@/lib/verifyContract";
import { orderPlace } from "@/server/account/orderPlace";
import { orderMilestones } from "@/server/orders/milestones";
import { orderTokenFor } from "@/server/orders/orderToken";
import { notFound, readLimit, RECORD_ID } from "@/server/account/readRoute";
import { orderResponseSchema } from "@/server/account/responses";
import { requireAccount } from "@/server/auth/session";
import { jsonResponse } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rupees = (paise: number) => paise / 100;

/** One of this account's orders. Someone else's ID and a made-up ID get the same 404. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const limited = await readLimit(request);
  if (limited) return limited;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    const { id } = await params;
    const found = RECORD_ID.test(id) ? await account.mine.order(id) : null;
    if (!found) return notFound();
    const { order, items, events, payments } = found;
    const intent = order.status === "PENDING" ? payments.find((p) => p.status === "pending" && p.provider === "mock" && order.source === "live") : undefined;
    const token = await orderTokenFor(order, items);
    return jsonResponse(
      orderResponseSchema.parse({
        ok: true,
        payUrl: intent ? `/pay/mock/${intent.intentId}` : null,
        verifyUrl: token ? verifyPath(token) : null,
        milestones: orderMilestones(order.details, items),
        order: {
          id: order.id,
          status: order.status,
          totalInr: rupees(order.totalPaise),
          ...orderPlace(order.details),
          cancelReason: order.cancelReason,
          createdAt: order.createdAt.toISOString(),
          items: items.map((i) => ({ productId: i.productId, qty: i.qty, unitInr: rupees(i.unitPaise) })),
          timeline: events.map((e) => ({ status: e.status, at: e.at.toISOString(), by: e.eventSource })),
          payments: payments.map((p) => ({ provider: p.provider, method: p.method, status: p.status, amountInr: rupees(p.amountPaise), at: p.createdAt.toISOString() })),
        },
      })
    );
  } catch (error) {
    logSafe.error("Reading an order failed", error);
    return jsonResponse({ ok: false, code: "ACCOUNT_UNAVAILABLE" }, 503);
  }
}
