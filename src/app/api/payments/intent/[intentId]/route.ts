import { type NextRequest } from "next/server";
import { INTENT_ID, intentResponseSchema, payRequestSchema } from "@/lib/paymentContract";
import { notFound, readLimit } from "@/server/account/readRoute";
import { requireAccount } from "@/server/auth/session";
import { logSafe } from "@/server/logSafe";
import { chargesFor, chooseHowToPay, ownedIntent } from "@/server/payments/intents";
import { playBank } from "@/server/payments/mockBank";
import { getProvider } from "@/server/payments/provider";
import { expirePendingOrders } from "@/server/payments/settle";
import { jsonResponse, validateRequest } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** The slow-bank outcome delivers 20 s after the answer. */
export const maxDuration = 30;

type Context = { params: Promise<{ intentId: string }> };
const unavailable = () => jsonResponse({ ok: false, code: "PAYMENTS_UNAVAILABLE" }, 503);

async function mine(request: NextRequest, params: Context["params"]) {
  const account = await requireAccount(request.headers);
  if (!account.ok) return { ok: false as const, response: account.response };
  const { intentId } = await params;
  const found = INTENT_ID.test(intentId) ? await ownedIntent(account.db, account.userId, intentId) : null;
  if (!found) return { ok: false as const, response: notFound() };
  await expirePendingOrders(account.db, new Date(), found.order.id);
  return { ok: true as const, db: account.db, row: (await ownedIntent(account.db, account.userId, intentId))! };
}

/** What the pay page shows, for the order's owner only. */
export async function GET(request: NextRequest, { params }: Context) {
  const limited = await readLimit(request);
  if (limited) return limited;
  try {
    const found = await mine(request, params);
    if (!found.ok) return found.response;
    const charges = await chargesFor(found.db, found.row.order);
    if (!charges) return jsonResponse({ ok: false, code: "ORDER_CHANGED" }, 409);
    return jsonResponse(
      intentResponseSchema.parse({
        ok: true,
        orderId: found.row.order.id,
        orderStatus: found.row.order.status,
        amountPaise: found.row.payment.amountPaise,
        method: found.row.payment.method,
        billing: charges.details.billing,
        monthlyPaise: charges.monthlyPaise,
        yearlyPaise: charges.yearlyPaise,
        yearlySavingsInr: charges.yearlySavingsInr,
        discountPercent: charges.discountPercent,
        expiresAt: found.row.order.expiresAt?.toISOString() ?? null,
      })
    );
  } catch (error) {
    logSafe.error("Reading a payment failed", error);
    return unavailable();
  }
}

/** The test-mode "bank": the buyer picks what happens, and a signed webhook reports it. */
export async function POST(request: NextRequest, { params }: Context) {
  const v = await validateRequest(request, payRequestSchema, "writes");
  if (!v.ok) return v.response;
  try {
    if (getProvider().name !== "mock") return notFound();
    const found = await mine(request, params);
    if (!found.ok) return found.response;
    if (found.row.order.status !== "PENDING") {
      return jsonResponse({ ok: false, code: "NOT_PAYABLE", orderId: found.row.order.id }, 409);
    }
    const chosen = await chooseHowToPay(found.db, found.row, v.data);
    if (!chosen) return jsonResponse({ ok: false, code: "ORDER_CHANGED" }, 409);
    await playBank({ intentId: found.row.payment.intentId, amountPaise: chosen.amountPaise }, v.data.outcome);
    return jsonResponse({ ok: true, orderId: found.row.order.id });
  } catch (error) {
    logSafe.error("The test payment failed to run", error);
    return unavailable();
  }
}
