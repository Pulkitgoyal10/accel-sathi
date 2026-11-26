/** Component tests: the cart provider, and a stand-in /api/cart that applies the real domain rules. */
import React from "react";
import { vi } from "vitest";
import { CartProvider } from "@/components/cart/CartProvider";
import { LocaleProvider } from "@/context/LocaleContext";
import { activeIds, changeCart, priceCart, type CartEntry } from "@/domain/cart";
import { GUEST_FLOOR_PROFILE } from "@/domain/productPage";
import type { CartData, CartRequest } from "@/lib/cartContract";
import { getCatalogue } from "@/server/data";

export const Providers = ({ children }: { children: React.ReactNode }) => (
  <LocaleProvider>
    <CartProvider>{children}</CartProvider>
  </LocaleProvider>
);

export function fakeCartApi(options: { start?: string[]; account?: CartData["account"] } = {}) {
  const catalogue = getCatalogue();
  const name = (id: string) => catalogue.find((p) => p.productId === id)!.productName;
  let entries: CartEntry[] = (options.start ?? []).map((productId) => ({ productId, qty: 1, savedForLater: false }));
  const state = {
    /** The next changes fail with this status. */
    failWith: null as number | null,
    /** A change waits for this before it is answered, so a test can look at the screen meanwhile. */
    hold: null as Promise<void> | null,
    requests: [] as CartRequest[],
    ids: () => activeIds(entries),
  };

  const view = (): CartData => {
    const priced = priceCart(activeIds(entries), GUEST_FLOOR_PROFILE, catalogue);
    return {
      ok: true,
      items: activeIds(entries),
      saved: entries.filter((e) => e.savedForLater).map((e) => ({ productId: e.productId, productName: name(e.productId) })),
      basis: "default",
      priced: priced && {
        lines: priced.bundle.items.map((i) => {
          const dep = i.isDependencyAddition ? priced.bundle.additionsForDependency.find((d) => d.productId === i.productId) : undefined;
          return {
            productId: i.productId, productName: i.productName, unit: i.unit, quantity: i.quantity, unitPriceInr: i.unitPriceInr,
            totalMonthlyInr: i.totalMonthlyInr, oneTimeSetupInr: i.oneTimeSetupInr,
            addedFor: dep ? { productId: dep.addedFor, productName: name(dep.addedFor) } : null,
            offer: i.offer ?? null,
          };
        }),
        held: priced.bundle.held.map((h) => ({ productId: h.productId, productName: h.productName, reasons: h.reasons })),
        addons: priced.addons.map(({ slot: _slot, alsoAdds, ...a }) => ({ ...a, alsoAdds: alsoAdds ?? null })),
        monthlyTotalInr: priced.quote.monthlyTotalInr,
        oneTimeSetupInr: priced.quote.oneTimeSetupInr,
        contractMonths: priced.quote.contractMonths,
        yearlyPlan: priced.quote.yearlyPlan,
      },
      account: options.account ?? { signedIn: false, canSaveForLater: false },
    };
  };

  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/account/me") return reply({ ok: true, otpMode: "demo", signedIn: false, guest: false });
      if (url === "/api/offers") return reply({ ok: true, offers: [], pickedToday: [] });
      if (url !== "/api/cart") throw new Error(`unexpected request: ${url}`);
      const request = JSON.parse(String(init!.body)) as CartRequest;
      state.requests.push(request);
      if (request.op !== "view") {
        await state.hold;
        if (state.failWith) return reply({ ok: false, code: "UNAVAILABLE" }, state.failWith);
        const result = changeCart(entries, request.op, request.productId!, GUEST_FLOOR_PROFILE, catalogue);
        if (!result.ok) return reply(result, 409);
        entries = result.entries;
      }
      return reply(view());
    })
  );
  return state;
}
