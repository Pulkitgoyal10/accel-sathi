import { NextRequest } from "next/server";
import { POST as quoteRoute } from "@/app/api/quote/route";

/** Profile used by order tests that only need "some genuine quote". */
export const TEST_QUOTE_PROFILE = {
  cityTier: 2, employeeCount: 2, numSites: 1, hasGstin: true, gstinStatus: "Active", segment: "prof",
};

/**
 * A real signed quote token from /api/quote for exact product IDs. Order tests use it
 * because /api/order (R1) no longer accepts a client bundle.
 */
export async function signedQuoteFor(
  productIds: string[],
  profile: Record<string, unknown> = TEST_QUOTE_PROFILE,
  ip = "203.0.113.250"
): Promise<{ quoteToken: string; monthlyTotalInr: number; itemIds: string[] }> {
  const req = new NextRequest(new URL("/api/quote", "http://localhost:3000"), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ profile, needs: { productIds } }),
  } as unknown as ConstructorParameters<typeof NextRequest>[1]);
  const res = await quoteRoute(req);
  const json = await res.json();
  if (res.status !== 200 || typeof json.quoteToken !== "string") {
    throw new Error(`quote failed: ${res.status}`);
  }
  return {
    quoteToken: json.quoteToken,
    monthlyTotalInr: json.quote.monthlyTotalInr,
    itemIds: json.bundle.items.map((i: { productId: string }) => i.productId),
  };
}
