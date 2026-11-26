import "server-only";
import { getAuth, getAuthDb } from "../auth/auth";
import { logSafe } from "../logSafe";
import type { AnyPgDb } from "../db/types";

/**
 * The signed-in account behind an order request, or null for a guest. If sign-in cannot be checked
 * the request is treated as a guest's, so the journey keeps working; a checkout request, which must
 * be stored, is then refused by the caller.
 */
export async function signedInAccount(headers: Headers): Promise<{ db: AnyPgDb; userId: string } | null> {
  if (!headers.get("cookie")?.includes("better-auth.session_token")) return null;
  try {
    const session = await getAuth().api.getSession({ headers });
    if (!session || session.user.isAnonymous) return null;
    return { db: getAuthDb(), userId: session.user.id };
  } catch (error) {
    logSafe.error("Checking the session for an order failed", error);
    return null;
  }
}
