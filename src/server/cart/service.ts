import "server-only";
import type { NextRequest } from "next/server";
import { activeIds, changeCart, priceCart, type CartEntry } from "@/domain/cart";
import { GUEST_FLOOR_PROFILE } from "@/domain/productPage";
import { cartResponseSchema, type CartData, type CartError, type CartProfile, type CartRequest } from "@/lib/cartContract";
import { getAuth, getAuthDb } from "../auth/auth";
import { hasConsent } from "../auth/consent";
import { getCatalogue, getProductById } from "../data";
import type { AnyPgDb } from "../db/types";
import { SIGNED_PRICE_MODE } from "../quoteIntegrity";
import { mergeGuestCart, readAccountCart, writeAccountCart } from "./accountCart";
import { newGuestId, readGuestCart, readGuestId, writeGuestCart } from "./guestStore";

type Owner =
  | { kind: "account"; db: AnyPgDb; userId: string }
  /** Everyone else, including a signed-in visitor who switched saved progress off: nothing of theirs goes to Postgres. */
  | { kind: "guest"; signedIn: boolean };

/** The user ID comes only from the verified session. Without a session cookie there is nothing to look up. */
async function ownerOf(request: NextRequest): Promise<Owner> {
  if (!request.headers.get("cookie")?.includes("better-auth.session_token")) return { kind: "guest", signedIn: false };
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session || session.user.isAnonymous) return { kind: "guest", signedIn: false };
  const db = getAuthDb();
  if (!(await hasConsent(db, session.user.id, "save_progress"))) return { kind: "guest", signedIn: true };
  return { kind: "account", db, userId: session.user.id };
}

/** Everything shown comes from the catalogue and the rules, worked out again on every request. */
export function cartView(entries: readonly CartEntry[], profile: CartProfile | undefined, account: CartData["account"]): CartData {
  const items = activeIds(entries);
  const priced = priceCart(items, profile ?? GUEST_FLOOR_PROFILE, getCatalogue(), SIGNED_PRICE_MODE);
  const nameOf = (id: string) => getProductById(id)?.productName ?? id;
  const addedFor = new Map(priced?.bundle.additionsForDependency.map((d) => [d.productId, d.addedFor]));

  return cartResponseSchema.parse({
    ok: true,
    items,
    saved: entries.filter((e) => e.savedForLater).map((e) => ({ productId: e.productId, productName: nameOf(e.productId) })),
    basis: profile ? "profile" : "default",
    priced: priced && {
      lines: priced.bundle.items.map((i) => {
        const parent = i.isDependencyAddition ? addedFor.get(i.productId) : undefined;
        return {
          productId: i.productId,
          productName: i.productName,
          unit: i.unit,
          quantity: i.quantity,
          unitPriceInr: i.unitPriceInr,
          totalMonthlyInr: i.totalMonthlyInr,
          oneTimeSetupInr: i.oneTimeSetupInr,
          addedFor: parent ? { productId: parent, productName: nameOf(parent) } : null,
          offer: i.offer ?? null,
        };
      }),
      held: priced.bundle.held.map((h) => ({
        productId: h.productId,
        productName: h.productName,
        reasons: h.reasons.map((r) => ({ ruleId: r.ruleId, message: r.message })),
      })),
      addons: priced.addons.map(({ slot: _slot, alsoAdds, ...a }) => ({ ...a, alsoAdds: alsoAdds ?? null })),
      monthlyTotalInr: priced.quote.monthlyTotalInr,
      oneTimeSetupInr: priced.quote.oneTimeSetupInr,
      contractMonths: priced.quote.contractMonths,
      yearlyPlan: priced.quote.yearlyPlan,
    },
    account,
  });
}

export type CartOutcome =
  | { ok: true; view: CartData; cookie: { set: string } | { clear: true } | null }
  | { ok: false; status: number; code: CartError };

const STATUS: Record<CartError, number> = {
  CART_FULL: 409,
  NOT_IN_CART: 409,
  UNKNOWN_PRODUCT: 404,
  SIGN_IN_REQUIRED: 401,
  CONSENT_REQUIRED: 403,
  UNAVAILABLE: 503,
};
const refuse = (code: CartError): CartOutcome => ({ ok: false, status: STATUS[code], code });

export async function handleCart(request: NextRequest, body: CartRequest): Promise<CartOutcome> {
  const owner = await ownerOf(request);
  const guestId = readGuestId(request);
  const account = owner.kind === "account" ? { signedIn: true, canSaveForLater: true } : { signedIn: owner.signedIn, canSaveForLater: false };

  if (body.op === "save_for_later" && owner.kind !== "account") {
    return refuse(owner.signedIn ? "CONSENT_REQUIRED" : "SIGN_IN_REQUIRED");
  }

  // A guest cart left in this browser joins the account here if the merge at sign-in did not happen.
  let entries =
    owner.kind === "account"
      ? guestId
        ? await mergeGuestCart(owner.db, owner.userId, guestId)
        : await readAccountCart(owner.db, owner.userId)
      : guestId
        ? await readGuestCart(guestId)
        : [];

  let cookie: Extract<CartOutcome, { ok: true }>["cookie"] = owner.kind === "account" && guestId ? { clear: true } : null;

  if (body.op !== "view") {
    const changed = changeCart(entries, body.op, body.productId!, body.profile ?? GUEST_FLOOR_PROFILE, getCatalogue());
    if (!changed.ok) return refuse(changed.code);
    entries = changed.entries;
    if (owner.kind === "account") await writeAccountCart(owner.db, owner.userId, entries);
    else {
      // The cookie is created by the first change, never by looking.
      const id = guestId ?? newGuestId();
      await writeGuestCart(id, entries);
      cookie = { set: id };
    }
  }

  return { ok: true, view: cartView(entries, body.profile, account), cookie };
}
