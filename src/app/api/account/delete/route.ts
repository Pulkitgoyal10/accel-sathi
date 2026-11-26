import { type NextRequest } from "next/server";
import { deleteRequestSchema } from "@/lib/accountContract";
import { deleteAccount } from "@/server/account/deleteAccount";
import { getAuth } from "@/server/auth/auth";
import { requireAccount } from "@/server/auth/session";
import { clearGuestCookie, deleteGuestCart, readGuestId } from "@/server/cart/guestStore";
import { jsonResponse, validateRequest } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Hard-deletes the signed-in account and signs the browser out. There is no undo. */
export async function POST(request: NextRequest) {
  const v = await validateRequest(request, deleteRequestSchema, "writes");
  if (!v.ok) return v.response;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    // A cart this browser still holds outside the account goes too.
    const guestId = readGuestId(request);
    if (guestId) await deleteGuestCart(guestId);
    await deleteAccount(account.db, account.userId);
  } catch (error) {
    logSafe.error("Account deletion failed", error);
    return jsonResponse({ ok: false, code: "DELETE_FAILED" }, 503);
  }
  const response = jsonResponse({ ok: true });
  // Before the sign-out cookies are appended: response.cookies rewrites the Set-Cookie header.
  clearGuestCookie(response);
  // The sessions are already gone; this only expires the cookies in the browser.
  try {
    const out = await getAuth().api.signOut({ headers: request.headers, asResponse: true });
    for (const cookie of out.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
  } catch (error) {
    logSafe.error("Clearing cookies after deletion failed", error);
  }
  return response;
}
