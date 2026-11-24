// @vitest-environment node
/**
 * R3 / finding R-3: registry lookups must not leak, through response time, whether an ID
 * exists, is a near-match, is unknown or is garbage. Every 200/400 branch is padded to the
 * same floor measured from request start, so the medians of all classes sit together.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as gstinLookup } from "@/app/api/lookup/gstin/route";
import { POST as udyamLookup } from "@/app/api/lookup/udyam/route";
import { _resetMemoryRateLimits } from "@/server/ratelimit";

const CALLS_PER_CLASS = 15;
const MAX_MEDIAN_GAP_MS = 25;
const MIN_MEDIAN_MS = 150;

type Handler = (req: NextRequest) => Promise<Response>;

function req(path: string, body: unknown, n: number): NextRequest {
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // A distinct documentation-range IP per call, so the 10/min lookup bucket never trips.
      "x-forwarded-for": `198.18.${Math.floor(n / 250)}.${(n % 250) + 1}`,
    },
    body: JSON.stringify(body),
  });
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Calls every class round-robin (so machine noise hits all classes alike) and returns the
 * median duration per class. One un-timed warm-up call per class loads data and JIT paths.
 */
async function measure(
  handler: Handler,
  path: string,
  classes: Record<string, { body: unknown; status: number; code?: string }>
): Promise<Record<string, number>> {
  const names = Object.keys(classes);
  const times: Record<string, number[]> = Object.fromEntries(names.map((n) => [n, []]));
  let n = 0;
  for (const name of names) {
    await handler(req(path, classes[name].body, n++));
  }
  for (let i = 0; i < CALLS_PER_CLASS; i++) {
    for (const name of names) {
      const { body, status, code } = classes[name];
      const t0 = performance.now();
      const res = await handler(req(path, body, n++));
      times[name].push(performance.now() - t0);
      expect(res.status).toBe(status);
      if (code) expect((await res.json()).code).toBe(code);
    }
  }
  return Object.fromEntries(names.map((name) => [name, Math.round(median(times[name]) * 10) / 10]));
}

function assertUniform(label: string, medians: Record<string, number>) {
  // Printed so the DoD report can quote the measured medians.
  console.log(`[lookupTiming] ${label} medians (ms):`, JSON.stringify(medians));
  const names = Object.keys(medians);
  for (const a of names) {
    expect(medians[a], `${label} ${a} median ≥ ${MIN_MEDIAN_MS} ms`).toBeGreaterThanOrEqual(MIN_MEDIAN_MS);
    for (const b of names) {
      if (a >= b) continue;
      expect(
        Math.abs(medians[a] - medians[b]),
        `${label} |median(${a}) − median(${b})| < ${MAX_MEDIAN_GAP_MS} ms`
      ).toBeLessThan(MAX_MEDIAN_GAP_MS);
    }
  }
}

describe("Lookup timing is uniform across outcome classes (R-3)", () => {
  beforeEach(() => {
    _resetMemoryRateLimits();
  });

  it("GSTIN: valid, typo, unknown, garbage and schema-invalid bodies share one timing class", async () => {
    const medians = await measure(gstinLookup as Handler, "/api/lookup/gstin", {
      // In the mock registry (Saffron Bakers).
      valid: { body: { gstin: "03PJNXS4821G1ZB" }, status: 200 },
      // Bad check character for 32TTNXB7384T1ZW (Balaji Dental Care LLP).
      typo: { body: { gstin: "32TTNXB7384T1ZA" }, status: 200, code: "DID_YOU_MEAN" },
      // Passes the checksum, not in the registry.
      unknown: { body: { gstin: "27AAPFU0939F1ZV" }, status: 200, code: "NOT_VERIFIED" },
      // Fails the format.
      garbage: { body: { gstin: "INVALID_FORMAT_1" }, status: 200, code: "NOT_VERIFIED" },
      // Fails Zod (empty string) → 400.
      schema: { body: { gstin: "" }, status: 400, code: "VALIDATION_FAILED" },
    });
    assertUniform("gstin", medians);
  }, 60_000);

  it("Udyam: valid, unknown, garbage and schema-invalid bodies share one timing class", async () => {
    const medians = await measure(udyamLookup as Handler, "/api/lookup/udyam", {
      valid: { body: { udyam: "UDYAM-KL-00-3078801" }, status: 200 },
      unknown: { body: { udyam: "UDYAM-DL-00-9999999" }, status: 200, code: "NOT_VERIFIED" },
      garbage: { body: { udyam: "UDYAM-NOT-VALID" }, status: 200, code: "NOT_VERIFIED" },
      schema: { body: { udyam: "" }, status: 400, code: "VALIDATION_FAILED" },
    });
    assertUniform("udyam", medians);
  }, 60_000);
});
