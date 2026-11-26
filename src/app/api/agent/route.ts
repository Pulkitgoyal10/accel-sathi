import { NextResponse, type NextRequest } from "next/server";
import { AGENT_MAX_BODY_BYTES, agentRequestSchema, agentResponseSchema } from "@/lib/agentContract";
import { validateRequest, jsonResponse, NO_STORE_HEADERS } from "@/server/routeHandler";
import { TRACE_HEADER } from "@/server/decisionTrace";
import { aiCaller } from "@/server/aiCaller";
import { signedInAccount } from "@/server/orders/account";
import { getAuthDb } from "@/server/auth/auth";
import { getAgentModel } from "@/server/agent/model";
import { runAgent } from "@/server/agent/run";
import { demoNow } from "@/server/agent/now";
import { logSafe } from "@/server/logSafe";

/** POST /api/agent: one Ask Sathi turn. Read-only; the chat itself is never stored. */
export async function POST(request: NextRequest) {
  const start = Date.now();
  const validation = await validateRequest(request, agentRequestSchema, "agent", AGENT_MAX_BODY_BYTES);
  if (!validation.ok) return validation.response;
  const { data, traceId, clientIp } = validation;

  let account: ReturnType<typeof signedInAccount> | undefined;
  const answer = await runAgent(data, {
    model: getAgentModel(data.lang, data.context ?? {}),
    caller: await aiCaller(request.headers, clientIp),
    tools: {
      traceId,
      account: () => (account ??= signedInAccount(request.headers)),
      db: () => {
        try {
          return getAuthDb();
        } catch {
          return null;
        }
      },
      now: demoNow(),
    },
  });

  const out = agentResponseSchema.safeParse(answer);
  if (!out.success) {
    logSafe.error("agent: response failed its own schema");
    return NextResponse.json(
      { ok: false, code: "INTERNAL_ERROR", message: "Sathi could not answer right now." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
  logSafe.request("POST", "/api/agent", 200, Date.now() - start);
  return jsonResponse(out.data, 200, { [TRACE_HEADER]: traceId });
}
