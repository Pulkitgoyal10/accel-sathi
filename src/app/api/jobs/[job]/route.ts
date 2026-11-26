import { type NextRequest } from "next/server";
import { getAuthDb } from "@/server/auth/auth";
import { isJobName, JOBS } from "@/server/jobs";
import { isFromQStash, kickOutboxRelay } from "@/server/jobs/qstash";
import { logSafe } from "@/server/logSafe";
import { jsonResponse, MAX_BODY_BYTES } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Scheduled jobs. Only QStash may call them: anything unsigned gets 401 before any work. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ job: string }> }) {
  const { job } = await params;
  const body = await request.text();
  if (body.length > MAX_BODY_BYTES || !(await isFromQStash(request.headers.get("upstash-signature"), body, request.nextUrl.pathname))) {
    return jsonResponse({ ok: false, code: "UNSIGNED" }, 401);
  }
  if (!isJobName(job)) return jsonResponse({ ok: false, code: "NOT_FOUND" }, 404);
  try {
    const result = await JOBS[job](getAuthDb());
    // Progression writes new outbox rows.
    if ("moved" in result && result.moved > 0) await kickOutboxRelay();
    return jsonResponse({ ok: true, job, ...result });
  } catch (error) {
    logSafe.error("A scheduled job failed", error);
    return jsonResponse({ ok: false, code: "JOB_FAILED" }, 503);
  }
}
