import { type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthDb } from "@/server/auth/auth";
import { otpMode } from "@/server/auth/demo";
import { relayOutbox } from "@/server/jobs/outboxRelay";
import { progressOrders } from "@/server/jobs/progressOrders";
import { runReminders } from "@/server/jobs/reminders";
import { logSafe } from "@/server/logSafe";
import { rollupRecent } from "@/server/rollup";
import { signedInAccount } from "@/server/orders/account";
import { expirePendingOrders } from "@/server/payments/settle";
import { jsonResponse, validateRequest } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The demo drawer's "Run jobs now": the handlers, called directly, for places QStash cannot reach.
 * Demo mode only. For anyone it does only what the clock already requires. For a signed-in visitor it
 * also moves THEIR OWN paid orders one simulated step.
 */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, z.object({}), "writes");
  if (!v.ok) return v.response;
  if (otpMode() !== "demo") return jsonResponse({ ok: false, code: "NOT_FOUND" }, 404);
  try {
    const db = getAuthDb();
    const account = await signedInAccount(request.headers);
    const expired = await expirePendingOrders(db);
    // One step for the visitor's own orders; everything else only moves when the clock says so.
    const moved = account
      ? (await progressOrders(db, { fastForwardUserId: account.userId })).moved
      : (await progressOrders(db)).moved;
    const { published } = await relayOutbox(db);
    await runReminders(db);
    await rollupRecent(db);
    return jsonResponse({ ok: true, expired: expired.length, moved, published });
  } catch (error) {
    logSafe.error("Running jobs failed", error);
    return jsonResponse({ ok: false, code: "JOBS_UNAVAILABLE" }, 503);
  }
}
