import { type NextRequest } from "next/server";
import { HandoffSchema } from "@/server/schemas";
import { validateRequest, jsonResponse } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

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
    message: "Simulated: no call is made in this demo. In a live service an advisor would call back within 2 hours.",
    slaMinutes: 120,
    preferredLanguage,
    simulated: true,
  });
}
