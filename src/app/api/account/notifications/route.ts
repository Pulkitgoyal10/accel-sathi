import { type NextRequest } from "next/server";
import { z } from "zod";
import { inboxSchema } from "@/lib/notificationContract";
import { readLimit, RECORD_ID } from "@/server/account/readRoute";
import { requireAccount } from "@/server/auth/session";
import { logSafe } from "@/server/logSafe";
import { markRead, readInbox } from "@/server/notifications/inbox";
import { signedInAccount } from "@/server/orders/account";
import { jsonResponse, validateRequest } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const localeSchema = z.enum(["en", "hi", "pa"]).catch("en");
const actionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("read"), id: z.string().regex(RECORD_ID) }),
  z.object({ op: z.literal("readAll") }),
]);

/**
 * The header bell asks this often, so a guest gets an empty, successful answer. A signed-in visitor
 * gets only their own rows.
 */
export async function GET(request: NextRequest) {
  const limited = await readLimit(request);
  if (limited) return limited;
  try {
    const account = await signedInAccount(request.headers);
    const locale = localeSchema.parse(request.nextUrl.searchParams.get("locale"));
    const inbox = account ? await readInbox(account.db, account.userId, locale) : { unread: 0, items: [] };
    return jsonResponse(inboxSchema.parse({ ok: true, signedIn: !!account, ...inbox }));
  } catch (error) {
    logSafe.error("Reading notifications failed", error);
    return jsonResponse({ ok: false, code: "ACCOUNT_UNAVAILABLE" }, 503);
  }
}

export async function POST(request: NextRequest) {
  const v = await validateRequest(request, actionSchema, "writes");
  if (!v.ok) return v.response;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    await markRead(account.db, account.userId, v.data.op === "read" ? v.data.id : null);
    return jsonResponse({ ok: true });
  } catch (error) {
    logSafe.error("Updating notifications failed", error);
    return jsonResponse({ ok: false, code: "ACCOUNT_UNAVAILABLE" }, 503);
  }
}
