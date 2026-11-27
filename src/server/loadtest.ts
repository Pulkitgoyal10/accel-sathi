import "server-only";
import crypto from "node:crypto";

/**
 * The load-test allow-list (V11, docs/scale/LOAD_TEST.md). It exists only on a server started with
 * LOADTEST=1, and never on a Vercel production deployment. The real limits are not changed: a caller
 * that proves it knows TOKEN_SECRET gets a fresh per-IP bucket for each request.
 */
export const LOADTEST_HEADER = "x-loadtest-token";

export function loadTestEnabled(): boolean {
  return process.env.LOADTEST === "1" && process.env.VERCEL_ENV !== "production";
}

export function isLoadTestRequest(headers: Headers): boolean {
  if (!loadTestEnabled()) return false;
  const secret = process.env.TOKEN_SECRET;
  const given = headers.get(LOADTEST_HEADER);
  if (!secret || !given) return false;
  const expected = crypto.createHmac("sha256", secret).update("accel-sathi-loadtest-v1").digest("hex");
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Store operations since start, counted only while load testing. Shown by deep health. */
export const storeOps = { postgresRequests: 0, mongoCommands: 0 };
