import "server-only";
import type { NextResponse } from "next/server";
import { jsonResponse } from "@/server/routeHandler";
import type { AnyPgDb } from "../db/types";
import { getAuth, getAuthDb } from "./auth";
import { hasConsent } from "./consent";

/**
 * The signed-in account that agreed to saved progress, or the refusal to send. The saved-quote routes
 * start here: no account or no consent means nothing is read or stored.
 */
export async function requireSavingAccount(
  headers: Headers
): Promise<{ ok: true; db: AnyPgDb; userId: string } | { ok: false; response: NextResponse }> {
  const session = await getAuth().api.getSession({ headers });
  if (!session || session.user.isAnonymous) return { ok: false, response: jsonResponse({ ok: false, code: "SIGN_IN_REQUIRED" }, 401) };
  const db = getAuthDb();
  if (!(await hasConsent(db, session.user.id, "save_progress"))) {
    return { ok: false, response: jsonResponse({ ok: false, code: "CONSENT_REQUIRED" }, 403) };
  }
  return { ok: true, db, userId: session.user.id };
}
