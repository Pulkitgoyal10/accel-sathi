import { type NextRequest } from "next/server";
import { notFound, readLimit, RECORD_ID } from "@/server/account/readRoute";
import { notificationResponseSchema } from "@/server/account/responses";
import { requireAccount } from "@/server/auth/session";
import { jsonResponse } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One of this account's notifications. Someone else's ID and a made-up ID get the same 404. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const limited = await readLimit(request);
  if (limited) return limited;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    const { id } = await params;
    const n = RECORD_ID.test(id) ? await account.mine.notification(id) : null;
    if (!n) return notFound();
    return jsonResponse(
      notificationResponseSchema.parse({
        ok: true,
        notification: {
          id: n.id,
          kind: n.kind,
          title: n.title,
          body: n.body,
          link: n.link,
          readAt: n.readAt?.toISOString() ?? null,
          createdAt: n.createdAt.toISOString(),
        },
      })
    );
  } catch (error) {
    logSafe.error("Reading a notification failed", error);
    return jsonResponse({ ok: false, code: "ACCOUNT_UNAVAILABLE" }, 503);
  }
}
