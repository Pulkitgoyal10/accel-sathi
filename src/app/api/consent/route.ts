import { type NextRequest } from "next/server";
import { z } from "zod";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { signConsentToken } from "@/server/tokens";
import { logSafe } from "@/server/logSafe";

const ConsentSchema = z.object({
  purposes: z.array(z.string()).min(1),
  checkboxes: z.record(z.string(), z.boolean()),
  language: z.enum(["en", "hi", "pa"]).default("en"),
});

const REQUIRED_PURPOSES = ["advisor", "kyc", "order_tracking"];

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, ConsentSchema, "writes");
  if (!validation.ok) {
    return validation.response;
  }

  const { purposes, checkboxes, language } = validation.data;

  // Check that all required purposes are present and explicitly checked (not pre-ticked)
  const missingPurposes: string[] = [];
  for (const p of REQUIRED_PURPOSES) {
    if (!purposes.includes(p) || checkboxes[p] !== true) {
      missingPurposes.push(p);
    }
  }

  if (missingPurposes.length > 0) {
    return jsonResponse(
      {
        ok: false,
        code: "CONSENT_INCOMPLETE",
        message: "All DPDP purposes must be explicitly accepted by the user before proceeding.",
        missingPurposes,
      },
      400
    );
  }

  const token = await signConsentToken(purposes, language);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  logSafe.request("POST", "/api/consent", 200, Date.now() - start);

  return jsonResponse({
    ok: true,
    consentToken: token,
    issuedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    explanation: {
      storage: "No personal data, contact details, or business identifiers are stored on the server.",
      retention: "The consent token expires automatically after 2 hours.",
      withdrawal: "You can withdraw consent at any time by closing your browser tab, which purges all session state.",
    },
  });
}
