import "server-only";
import { Client, Receiver } from "@upstash/qstash";
import { logSafe } from "../logSafe";

const PUBLISH_TIMEOUT_MS = 1500;

/**
 * Where QStash can reach this deployment, or null. Local addresses are refused: QStash cannot call
 * them, and a local run must never queue work for another deployment.
 */
export function jobsBaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.JOBS_BASE_URL || (env.VERCEL_URL ? `https://${env.VERCEL_URL}` : "");
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || /^(localhost$|127\.|\[::1\])/.test(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** True only for a body signed by QStash with one of this project's two signing keys, for this path. */
export async function isFromQStash(signature: string | null, body: string, pathname: string): Promise<boolean> {
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!signature || !currentSigningKey || !nextSigningKey) return false;
  try {
    await new Receiver({ currentSigningKey, nextSigningKey }).verify({ signature, body });
    // The signed subject is the URL it was sent to: a signature for one job does not open another.
    const claims = JSON.parse(Buffer.from(signature.split(".")[1], "base64url").toString("utf8")) as { sub?: unknown };
    return typeof claims.sub === "string" && new URL(claims.sub).pathname === pathname;
  } catch {
    return false;
  }
}

/**
 * Asks QStash to run the outbox relay now. Best effort: it never fails or delays the request for
 * long, because the minute schedule picks up anything missed.
 */
export async function kickOutboxRelay(): Promise<boolean> {
  const token = process.env.QSTASH_TOKEN;
  const base = jobsBaseUrl();
  if (!token || !base) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const client = new Client({ token, ...(process.env.QSTASH_URL ? { baseUrl: process.env.QSTASH_URL } : {}) });
    await Promise.race([
      client.publishJSON({ url: `${base}/api/jobs/outbox-relay`, body: {} }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("QStash publish timed out")), PUBLISH_TIMEOUT_MS);
      }),
    ]);
    return true;
  } catch (error) {
    logSafe.warn("Publishing to QStash failed", { reason: error instanceof Error ? error.name : "unknown" });
    return false;
  } finally {
    clearTimeout(timer);
  }
}
