// @vitest-environment node
import { describe, it, expect } from "vitest";
import { buildBundle } from "@/domain/bundle";
import { priceCart } from "@/domain/cart";
import { evaluateOffers, nextFriday, offerInputSchema, type OfferInput } from "@/domain/offers";
import { SETUP_WAIVER_RULES } from "@/domain/offerRules";
import { GUEST_FLOOR_PROFILE } from "@/domain/productPage";
import { quote, YEARLY_DISCOUNT_PERCENT } from "@/domain/quote";
import { getRule } from "@/domain/rules";
import { formatRemaining, quoteExpiryMs } from "@/lib/quoteExpiry";
import { signQuoteToken } from "@/server/tokens";
import { getCatalogue } from "@/server/data";
import { buildOffers } from "../../scripts/seed/offers";

const catalogue = getCatalogue();
const wifi = catalogue.find((p) => p.slot === "wifi")!;
const today = new Date("2026-07-15T00:00:00Z"); // a Wednesday
const seeded = buildOffers({ today } as never).map((o) => offerInputSchema.parse(o));
const sites = (numSites: number) => ({ ...GUEST_FLOOR_PROFILE, numSites });

function offersFor(ids: string[], profile = GUEST_FLOOR_PROFILE, campaigns: OfferInput[] = seeded, now = today) {
  const priced = priceCart(ids, profile, catalogue)!;
  return evaluateOffers(campaigns, {
    profile,
    items: priced.bundle.items.map((i) => ({ productId: i.productId, category: i.category })),
    quote: priced.quote,
    maxTypicalInstallDays: priced.bundle.maxTypicalInstallDays,
    now,
  });
}
const ids = (list: { id: string }[]) => list.map((o) => o.id);

describe("which offers apply", () => {
  it.each([
    ["a broadband cart, one site", ["P04"], 1, ["offer_yearly", "offer_data_booster", "offer_festive", "install_slot"], ["offer_multisite", "offer_setup_waived"]],
    ["the same with two sites", ["P04"], 2, ["offer_multisite"], []],
    ["a software-only cart", ["P16"], 1, ["offer_yearly", "offer_festive", "install_slot"], ["offer_data_booster", "offer_multisite"]],
    ["a slow-to-install cart", ["P01"], 1, ["offer_yearly"], ["install_slot"]],
  ])("%s", (_label, cart, numSites, shown, hidden) => {
    const got = ids(offersFor(cart, sites(numSites)));
    for (const id of shown) expect(got, id).toContain(id);
    for (const id of hidden) expect(got, id).not.toContain(id);
  });

  it("an empty cart has none; offers outside their dates are hidden", () => {
    expect(evaluateOffers(seeded, { profile: GUEST_FLOOR_PROFILE, items: [], quote: quote(buildBundle(GUEST_FLOOR_PROFILE, { productIds: ["none"] }, { catalogue })), maxTypicalInstallDays: 0, now: today })).toEqual([]);
    expect(ids(offersFor(["P04"], GUEST_FLOOR_PROFILE, seeded, new Date("2027-12-01")))).toEqual(["install_slot"]);
  });

  it("stage and KYC campaigns, unknown conditions and money-like benefits without a rule stay hidden", () => {
    const base = seeded.find((o) => o.id === "offer_festive")!;
    const odd: OfferInput[] = [
      { ...base, id: "unknown_condition", condition: { loyaltyTier: "gold" } },
      { ...base, id: "no_condition", condition: {} },
      { ...base, id: "free_month", benefit: { type: "free_month" } },
      { ...base, id: "fake_waiver", benefit: { type: "setup_fee_waived" } },
      { ...base, id: "wrong_percent", demo: false, benefit: { type: "percent_off", percent: 50 } },
    ];
    expect(ids(offersFor(["P04"], GUEST_FLOOR_PROFILE, odd))).toEqual(["install_slot"]);
  });

  it("only the yearly rule is shown without a Demo label, whatever a campaign claims", () => {
    const claims = seeded.map((o) => ({ ...o, demo: false }));
    for (const list of [offersFor(["P04", wifi.productId], sites(2), claims), offersFor(["P04", wifi.productId], sites(2))]) {
      expect(list.filter((o) => !o.demo).map((o) => o.kind)).toEqual(["yearly_saving"]);
    }
    const yearly = offersFor(["P04"]).find((o) => o.kind === "yearly_saving")!;
    expect(yearly).toMatchObject({ percent: YEARLY_DISCOUNT_PERCENT, amountInr: priceCart(["P04"], GUEST_FLOOR_PROFILE, catalogue)!.quote.yearlyPlan.annualSavingsInr });
  });

  it("the install slot's day is the next Friday", () => {
    expect(nextFriday(today)).toBe("2026-07-17");
    expect(nextFriday(new Date("2026-07-17T00:00:00Z"))).toBe("2026-07-24");
  });
});

describe("a price changes only through a registered rule", () => {
  it("adding Secure Wi-Fi: its setup fee is waived, and the setup total drops by exactly that fee", () => {
    const without = priceCart(["P04"], GUEST_FLOOR_PROFILE, catalogue)!.quote;
    const priced = priceCart(["P04", wifi.productId], GUEST_FLOOR_PROFILE, catalogue)!;
    expect(wifi.oneTimeSetupInr).toBeGreaterThan(0);
    expect(priced.quote.oneTimeSetupInr).toBe(without.oneTimeSetupInr);
    expect(priced.quote.appliedOffers).toEqual([
      { ruleId: "R_OFFER_WIFI", productId: wifi.productId, productName: wifi.productName, waivedSetupInr: wifi.oneTimeSetupInr },
    ]);
    expect(priced.quote.receipt.lines.find((l) => l.productId === wifi.productId)!.ruleIds).toContain("R_OFFER_WIFI");
    // Monthly prices are untouched.
    expect(priced.quote.monthlyTotalInr).toBe(priced.bundle.items.reduce((sum, i) => sum + i.unitPriceInr * i.quantity, 0));
  });

  it("every waiver rule is registered with a version, and is a demo offer", () => {
    for (const rule of SETUP_WAIVER_RULES) {
      expect(getRule(rule.ruleId)).toMatchObject({ kind: "offer", version: "1.0.0" });
      expect(rule.demo).toBe(true);
    }
  });

  it("for every product, the quoted setup fee is the catalogue fee unless a registered rule says otherwise", () => {
    const big = { cityTier: 1, employeeCount: 200, numSites: 5, hasGstin: true, gstinStatus: "Active" as const };
    for (const p of catalogue) {
      const line = buildBundle(big, { productIds: [p.productId] }, { catalogue }).items.find((i) => i.productId === p.productId);
      if (!line) continue;
      const full = p.oneTimeSetupInr * (p.unit.includes("per site") ? big.numSites : 1);
      expect(line.oneTimeSetupInr + (line.offer?.waivedSetupInr ?? 0), p.productId).toBe(full);
      if (line.offer) expect(SETUP_WAIVER_RULES.map((r) => r.slot)).toContain(p.slot);
    }
  });

  it("campaign documents cannot change a price", () => {
    const priced = priceCart(["P04", wifi.productId], GUEST_FLOOR_PROFILE, catalogue)!;
    const before = JSON.stringify(priced.quote);
    offersFor(["P04", wifi.productId]);
    expect(JSON.stringify(priced.quote)).toBe(before);
  });
});

describe("the countdown", () => {
  it("ends exactly when the signed quote token expires", async () => {
    const token = await signQuoteToken({
      v: 1,
      profile: { cityTier: 2, employeeCount: 1, numSites: 1, hasGstin: false, gstinStatus: null },
      items: [{ id: "P04", qty: 1 }],
      monthlyTotalInr: 999,
      oneTimeSetupInr: 0,
      contractMonths: 6,
      maxTypicalInstallDays: 2,
      ruleCodes: ["R_TIER"],
      traceId: "t",
    });
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { exp: number; iat: number };
    expect(quoteExpiryMs(token)).toBe(claims.exp * 1000);
    expect(claims.exp - claims.iat).toBe(2 * 60 * 60);
    expect(formatRemaining(quoteExpiryMs(token)! - (claims.exp * 1000 - 6_860_000))).toBe("1:54:20");
  });

  it("says nothing once the time is up, and ignores junk", () => {
    expect(formatRemaining(0)).toBeNull();
    expect(formatRemaining(-5000)).toBeNull();
    expect(quoteExpiryMs("junk")).toBeNull();
  });
});
