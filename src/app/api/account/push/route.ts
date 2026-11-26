import { type NextRequest } from "next/server";
import { z } from "zod";
import { pushStatusSchema } from "@/lib/notificationContract";
import { readLimit } from "@/server/account/readRoute";
import { appendConsent } from "@/server/auth/consent";
import { requireAccount } from "@/server/auth/session";
import { logSafe } from "@/server/logSafe";
import { pushSubscriptionSchema, vapidConfig } from "@/server/notifications/push";
import { signedInAccount } from "@/server/orders/account";
import { jsonResponse, validateRequest } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const actionSchema = z.discriminatedUnion("op", [
  // `consent: true` is the visitor tapping "Allow" under the text that says what will be sent.
  z.object({ op: z.literal("subscribe"), consent: z.literal(true), subscription: pushSubscriptionSchema }),
  z.object({ op: z.literal("unsubscribe"), endpoint: z.string().max(1024) }),
]);

export async function GET(request: NextRequest) {
  const limited = await readLimit(request);
  if (limited) return limited;
  try {
    const account = await signedInAccount(request.headers);
    return jsonResponse(pushStatusSchema.parse({ ok: true, signedIn: !!account, publicKey: vapidConfig()?.publicKey ?? null }));
  } catch (error) {
    logSafe.error("Reading the push settings failed", error);
    return jsonResponse({ ok: false, code: "ACCOUNT_UNAVAILABLE" }, 503);
  }
}

export async function POST(request: NextRequest) {
  const v = await validateRequest(request, actionSchema, "writes");
  if (!v.ok) return v.response;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    const { db, userId, mine } = account;
    if (v.data.op === "unsubscribe") await mine.removePushSubscription(v.data.endpoint);
    else {
      await appendConsent(db, userId, "notifications", true);
      await mine.savePushSubscription(v.data.subscription.endpoint, v.data.subscription.keys);
    }
    return jsonResponse({ ok: true });
  } catch (error) {
    logSafe.error("Saving a push subscription failed", error);
    return jsonResponse({ ok: false, code: "ACCOUNT_UNAVAILABLE" }, 503);
  }
}
