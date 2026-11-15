import { type NextRequest } from "next/server";
import { z } from "zod";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

const HandoffSchema = z.object({
  reason: z.string().max(300).optional(),
  preferredLanguage: z.enum(["en", "hi", "pa"]).default("en"),
  currentStep: z.string().max(50).optional(),
});

export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, HandoffSchema, "writes");
  if (!validation.ok) {
    return validation.response;
  }

  const { reason, preferredLanguage } = validation.data;

  // Stores nothing server-side per "Forget" principle
  logSafe.info("Human advisor callback requested (Simulated)", {
    reasonProvided: Boolean(reason),
    lang: preferredLanguage,
  });

  logSafe.request("POST", "/api/handoff", 200, Date.now() - start);

  return jsonResponse({
    ok: true,
    message: "A dedicated Airtel SYNC business advisor will contact you within 2 hours.",
    slaMinutes: 120,
    preferredLanguage,
    simulated: true,
  });
}
