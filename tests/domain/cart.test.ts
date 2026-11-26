import { describe, it, expect } from "vitest";
import { activeIds, changeCart, clampQuantity, mergeCarts, priceCart, type CartEntry } from "@/domain/cart";
import { buildBundle, calculateQuantity } from "@/domain/bundle";
import { MAX_PICKS } from "@/domain/listing";
import { GUEST_FLOOR_PROFILE } from "@/domain/productPage";
import { quote } from "@/domain/quote";
import { getCatalogue } from "@/server/data";

const catalogue = getCatalogue();
const byId = (id: string) => catalogue.find((p) => p.productId === id)!;
const profile = { cityTier: 1, employeeCount: 12, numSites: 3, hasGstin: true, gstinStatus: "Active" as const, segment: "multi" };
const entry = (productId: string, qty = 1, savedForLater = false): CartEntry => ({ productId, qty, savedForLater });
const change = (entries: CartEntry[], op: Parameters<typeof changeCart>[1], id: string) => changeCart(entries, op, id, profile, catalogue);
const changed = (entries: CartEntry[], op: Parameters<typeof changeCart>[1], id: string) => {
  const r = change(entries, op, id);
  if (!r.ok) throw new Error(r.code);
  return r.entries;
};

describe("priceCart", () => {
  it("is quote(buildBundle()) over the same product IDs, for several carts and profiles", () => {
    for (const ids of [["P04", "P23"], ["P01"], ["P09", "P07", "P16"], ["P10", "P21", "P05"]]) {
      for (const p of [GUEST_FLOOR_PROFILE, profile]) {
        const bundle = buildBundle(p, { productIds: ids }, { catalogue });
        expect(priceCart(ids, p, catalogue)?.quote, `${ids} ${p.employeeCount}`).toEqual(quote(bundle));
      }
    }
  });

  it("an empty cart has no price (buildBundle with no IDs would price the whole catalogue)", () => {
    expect(priceCart([], profile, catalogue)).toBeNull();
  });

  it("shows what R_DEP adds and for which product", () => {
    const priced = priceCart(["P23"], profile, catalogue)!;
    expect(priced.bundle.additionsForDependency).toMatchObject([{ addedFor: "P23" }]);
    expect(priced.bundle.items).toHaveLength(2);
  });

  it("suggests no add-on for a slot the cart already fills, and discloses what one drags in", () => {
    const withCctv = priceCart(["P04", "P23"], GUEST_FLOOR_PROFILE, catalogue)!;
    expect(withCctv.addons.map((a) => a.productId)).not.toContain("P23");
    const failover = priceCart(["P04"], profile, catalogue)!.addons.find((a) => a.productId === "P09")!;
    expect(failover.alsoAdds).toBeDefined(); // P04 does not satisfy the failover's base list
  });
});

describe("quantities are clamped by the rules", () => {
  it("never above what calculateQuantity would put in a quote, never below 1", () => {
    for (const p of catalogue) {
      const max = clampQuantity(p, 1_000_000);
      expect(max, p.productId).toBeGreaterThanOrEqual(1);
      expect(calculateQuantity(p, { ...profile, employeeCount: 500, numSites: 100 }), p.productId).toBeLessThanOrEqual(max);
      for (const low of [0, -5, Number.NaN]) expect(clampQuantity(p, low)).toBe(1);
    }
  });

  it("an added product gets the rules' quantity for the profile", () => {
    expect(changed([], "add", "P01")).toEqual([entry("P01", calculateQuantity(byId("P01"), profile))]);
  });
});

describe("mergeCarts", () => {
  it("keeps both carts' items, each once, with the larger clamped quantity", () => {
    const merged = mergeCarts([entry("P01", 2), entry("P16", 5)], [entry("P01", 999), entry("P23", 2)], catalogue);
    expect(merged.map((e) => e.productId)).toEqual(["P01", "P16", "P23"]);
    expect(merged[0].qty).toBe(clampQuantity(byId("P01"), 999));
  });

  it("is safe to run twice, keeps both of one slot, and drops unknown products", () => {
    const guest = [entry("P02"), entry("P99")];
    const once = mergeCarts([entry("P01")], guest, catalogue);
    expect(once.map((e) => e.productId)).toEqual(["P01", "P02"]);
    expect(mergeCarts(once, guest, catalogue)).toEqual(once);
  });

  it("a product active in either cart stays active", () => {
    expect(mergeCarts([entry("P01", 1, true)], [entry("P01")], catalogue)[0].savedForLater).toBe(false);
    expect(mergeCarts([entry("P01", 1, true)], [], catalogue)[0].savedForLater).toBe(true);
  });
});

describe("changeCart", () => {
  it("adding replaces a substitute in the same slot, and adding twice changes nothing", () => {
    const one = changed([], "add", "P01");
    expect(activeIds(changed(one, "add", "P02"))).toEqual(["P02"]);
    expect(changed(one, "add", "P01")).toEqual(one);
  });

  it(`takes ${MAX_PICKS} products, then says it is full`, () => {
    let entries: CartEntry[] = [];
    for (const id of ["P01", "P07", "P16", "P17", "P20"]) entries = changed(entries, "add", id);
    expect(change(entries, "add", "P23")).toEqual({ ok: false, code: "CART_FULL" });
  });

  it("save for later leaves the price; moving back never loses the product it replaces", () => {
    let entries = changed(changed([], "add", "P01"), "save_for_later", "P01");
    expect(activeIds(entries)).toEqual([]);
    entries = changed(entries, "add", "P02");
    entries = changed(entries, "move_to_cart", "P01");
    expect(activeIds(entries)).toEqual(["P01"]);
    expect(entries.find((e) => e.productId === "P02")?.savedForLater).toBe(true);
  });

  it("refuses unknown products and changes to items that are not there", () => {
    expect(change([], "add", "P99")).toEqual({ ok: false, code: "UNKNOWN_PRODUCT" });
    for (const op of ["save_for_later", "move_to_cart"] as const) expect(change([], op, "P01")).toEqual({ ok: false, code: "NOT_IN_CART" });
    expect(changed([], "remove", "P01")).toEqual([]);
  });
});
