import { type NextRequest } from "next/server";
import { exportRequestSchema } from "@/lib/accountContract";
import { buildExport } from "@/server/account/export";
import { exportSchema } from "@/server/account/responses";
import { requireAccount } from "@/server/auth/session";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Download my data". A POST, so another site cannot trigger it with a link. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, exportRequestSchema, "dataExport");
  if (!v.ok) return v.response;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    const data = await buildExport(account.db, account.userId);
    if (!data) return jsonResponse({ ok: false, code: "SIGN_IN_REQUIRED" }, 401);
    return jsonResponse(exportSchema.parse(data), 200, { "Content-Disposition": 'attachment; filename="accel-sathi-my-data.json"' });
  } catch (error) {
    logSafe.error("Data export failed", error);
    return jsonResponse({ ok: false, code: "ACCOUNT_UNAVAILABLE" }, 503);
  }
}
