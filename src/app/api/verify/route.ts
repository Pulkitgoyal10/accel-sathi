import { type NextRequest } from "next/server";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { verifyReceiptToken } from "@/server/tokens";
import { recomputeFromQuoteToken, recomputeInputFromOrder, type RecomputeInput } from "@/server/quoteIntegrity";
import { logSafe } from "@/server/logSafe";
import { VerifyRequestSchema, VerifyResponseSchema, type VerifyResponse, type VerifyCode } from "@/lib/verifyContract";

/** Nothing about the token is echoed: no items, no total, no rule codes. */
function refused(code: VerifyCode): VerifyResponse {
  return {
    genuine: false,
    recomputed: false,
    matches: false,
    code,
    items: [],
    monthlyTotalInr: null,
    ruleCodes: [],
    expiresAt: null,
  };
}

/**
 * POST /api/verify { token } (R5). Checks a quote or order token's signature and expiry,
 * then re-runs the SAME recompute /api/order uses (recomputeFromQuoteToken) and says
 * whether today's rules and catalogue give the same items and totals. Stores nothing.
 * Rate limit: "writes", so demo scans never eat the registry-lookup budget.
 */
export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, VerifyRequestSchema, "writes");
  if (!validation.ok) return validation.response;

  const check = await verifyReceiptToken(validation.data.token);
  let body: VerifyResponse;

  if (check.status !== "ok") {
    body = refused(check.status === "expired" ? "TOKEN_EXPIRED" : "TOKEN_INVALID");
  } else {
    const input: RecomputeInput | null =
      check.kind === "quote" ? check.payload : recomputeInputFromOrder(check.payload);
    const ruleCodes = check.payload.ruleCodes ?? [];
    if (!input) {
      body = { ...refused("NOT_RECOMPUTABLE"), genuine: true, ruleCodes, expiresAt: check.expiresAt };
    } else {
      const recomputed = recomputeFromQuoteToken(input);
      body = {
        genuine: true,
        recomputed: true,
        matches: recomputed.matches,
        code: recomputed.matches ? "VERIFIED" : "MISMATCH",
        // Names, quantities and line prices from today's catalogue, not from the token.
        items: recomputed.bundle.items.map((i) => ({
          id: i.productId,
          name: i.productName,
          qty: i.quantity,
          monthlyInr: i.totalMonthlyInr,
        })),
        monthlyTotalInr: recomputed.quote.monthlyTotalInr,
        ruleCodes,
        expiresAt: check.expiresAt,
      };
    }
  }

  // Output is checked against the strict schema before it leaves (no extra keys, ever).
  const out = VerifyResponseSchema.safeParse(body);
  if (!out.success) {
    logSafe.error("verify: response failed its own schema");
    return jsonResponse({ ok: false, code: "INTERNAL_ERROR", message: "Could not verify right now." }, 500);
  }
  logSafe.request("POST", "/api/verify", 200, Date.now() - start);
  return jsonResponse(out.data);
}
