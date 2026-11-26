import "server-only";
import type { NextResponse } from "next/server";
import { jsonResponse } from "@/server/routeHandler";
import { forUser, type ForUser } from "../account/forUser";
import type { AnyPgDb } from "../db/types";
import { getAuth, getAuthDb } from "./auth";
import { hasConsent } from "./consent";

type Account = { ok: true; db: AnyPgDb; userId: string; mine: ForUser } | { ok: false; response: NextResponse };

/**
 * The signed-in account, with its scoped queries. The user ID comes only from the verified session.
 * Reading, exporting and deleting one's own data start here: they need no consent, so withdrawing
 * one never locks anybody out of their account.
 */
export async function requireAccount(headers: Headers): Promise<Account> {
  const session = await getAuth().api.getSession({ headers });
  if (!session || session.user.isAnonymous) return { ok: false, response: jsonResponse({ ok: false, code: "SIGN_IN_REQUIRED" }, 401) };
  const db = getAuthDb();
  return { ok: true, db, userId: session.user.id, mine: forUser(db, session.user.id) };
}

/**
 * The signed-in account that agreed to saved progress. The routes that store or reopen saved
 * progress start here: no account or no consent means nothing is read or stored.
 */
export async function requireSavingAccount(headers: Headers): Promise<Account> {
  const account = await requireAccount(headers);
  if (!account.ok) return account;
  if (!(await hasConsent(account.db, account.userId, "save_progress"))) {
    return { ok: false, response: jsonResponse({ ok: false, code: "CONSENT_REQUIRED" }, 403) };
  }
  return account;
}
