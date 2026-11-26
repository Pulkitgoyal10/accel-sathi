import { type NextRequest } from "next/server";
import { getAuth, getAuthDb } from "@/server/auth/auth";
import { otpMode } from "@/server/auth/demo";
import { describeSession } from "@/server/auth/otp";
import { jsonResponse } from "@/server/routeHandler";
import { logSafe } from "@/server/logSafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const mode = otpMode();
    const me = await describeSession({ auth: getAuth(), db: getAuthDb(), mode }, request.headers);
    return jsonResponse({ ok: true, otpMode: mode, ...me });
  } catch (error) {
    logSafe.error("Session lookup failed", error);
    return jsonResponse({ ok: false, code: "AUTH_UNAVAILABLE" }, 503);
  }
}
