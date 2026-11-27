import { type NextRequest } from "next/server";
import { allowedProps, eventBatchSchema } from "@/lib/funnel";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { getAuth, getAuthDb } from "@/server/auth/auth";
import { recordEvents } from "@/server/analytics/recordEvent";
import { logSafe } from "@/server/logSafe";

/** POST /api/events: stores a batch only for a visitor with an analytics consent in force. Otherwise it is dropped. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, eventBatchSchema, "feed");
  if (!v.ok) return v.response;
  try {
    const session = request.headers.get("cookie")?.includes("better-auth.session_token")
      ? await getAuth().api.getSession({ headers: request.headers })
      : null;
    const stored = session
      ? await recordEvents(getAuthDb(), session.user.id, v.data.events.map((e) => ({ name: e.name, props: allowedProps(e.props) })))
      : 0;
    return jsonResponse({ ok: true, stored });
  } catch (error) {
    // Analytics must never get in a visitor's way.
    logSafe.error("Recording events failed", error);
    return jsonResponse({ ok: true, stored: 0 });
  }
}
