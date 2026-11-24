import "server-only";

import crypto from "node:crypto";

/**
 * Uniform timing for registry lookups (R3, audit finding R-3).
 *
 * Every lookup response except a 429 is held until LOOKUP_FLOOR_MS + 0–LOOKUP_JITTER_MS
 * have passed since the request started, so a hit, a near-match, an unknown ID, garbage
 * and a schema failure all land in the same timing class. A 429 may return at once: it
 * depends on the caller's own request rate, not on any ID.
 *
 * The floor sits well above the slowest real branch (a near-match scan is ~1 ms locally),
 * so the work done never shows through.
 */
export const LOOKUP_FLOOR_MS = 150;
export const LOOKUP_JITTER_MS = 20;

/** Milliseconds this request must still wait. `now` and `start` come from performance.now(). */
export function lookupPadMs(start: number, now: number, jitterMs: number): number {
  return Math.max(0, start + LOOKUP_FLOOR_MS + jitterMs - now);
}

/** Waits until the floor (plus fresh random jitter) has passed since `start`. */
export async function padLookup(start: number): Promise<void> {
  const jitter = crypto.randomInt(0, LOOKUP_JITTER_MS + 1);
  const wait = lookupPadMs(start, performance.now(), jitter);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}

/**
 * Runs a lookup handler and pads its response to the timing floor. `start` is taken
 * before the handler runs, so request validation (Zod, JSON, size) is inside the floor.
 */
export async function withLookupTiming<R extends { status: number }>(handler: () => Promise<R>): Promise<{ response: R; start: number }> {
  const start = performance.now();
  const response = await handler();
  if (response.status !== 429) await padLookup(start);
  return { response, start };
}
