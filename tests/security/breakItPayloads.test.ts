// @vitest-environment node
/**
 * R7: the /break-it attack constants are what the cards say they are, against the real routes.
 * A4 needs one GSTIN of each class; A2's old-style body must fail validation, not price checks.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as gstinLookup } from "@/app/api/lookup/gstin/route";
import { POST as consentRoute } from "@/app/api/consent/route";
import { POST as quoteRoute } from "@/app/api/quote/route";
import { POST as orderRoute } from "@/app/api/order/route";
import { _resetMemoryRateLimits } from "@/server/ratelimit";
import { isValidGstin } from "@/domain/gstin";
import { KIRANA_QUOTE_BODY, LOOKUP_GSTINS, OLD_STYLE_ORDER_BUNDLE, forgeQuoteToken } from "@/lib/breakIt";

function req(path: string, body: unknown): NextRequest {
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.91" },
    body: JSON.stringify(body),
  });
}

async function consentToken(): Promise<string> {
  const res = await consentRoute(
    req("/api/consent", {
      purposes: ["advisor", "kyc", "order_tracking"],
      checkboxes: { advisor: true, kyc: true, order_tracking: true },
      language: "en",
    })
  );
  return (await res.json()).consentToken;
}

describe("/break-it payloads (R7)", () => {
  beforeEach(() => _resetMemoryRateLimits());

  it("A4 GSTINs: one registry hit, one typo near-match, one checksum-valid unknown", async () => {
    expect(isValidGstin(LOOKUP_GSTINS.lookupReal)).toBe(true);
    expect(isValidGstin(LOOKUP_GSTINS.lookupTypo)).toBe(false);
    expect(isValidGstin(LOOKUP_GSTINS.lookupUnknown)).toBe(true);
    const real = await (await gstinLookup(req("/api/lookup/gstin", { gstin: LOOKUP_GSTINS.lookupReal }))).json();
    const typo = await (await gstinLookup(req("/api/lookup/gstin", { gstin: LOOKUP_GSTINS.lookupTypo }))).json();
    const unknown = await (await gstinLookup(req("/api/lookup/gstin", { gstin: LOOKUP_GSTINS.lookupUnknown }))).json();
    expect(real.ok).toBe(true);
    expect(typo.code).toBe("DID_YOU_MEAN");
    expect(unknown.code).toBe("NOT_VERIFIED");
  });

  it("A1: the forged kirana quote is refused with 401 by /api/order", async () => {
    const quote = await (await quoteRoute(req("/api/quote", KIRANA_QUOTE_BODY))).json();
    expect(quote.quote.monthlyTotalInr).toBeGreaterThan(1);
    const forged = forgeQuoteToken(quote.quoteToken)!;
    const res = await orderRoute(req("/api/order", { consentToken: await consentToken(), quoteToken: forged }));
    expect(res.status).toBe(401);
  });

  it("A2: the old-style ₹1 order body is refused with 400", async () => {
    const res = await orderRoute(req("/api/order", { consentToken: await consentToken(), bundle: OLD_STYLE_ORDER_BUNDLE }));
    expect(res.status).toBe(400);
  });
});
