// @vitest-environment node
/**
 * R3 / finding R-4: a near-match scan probes every 1-edit neighbour of the input. It may only
 * run when the input fails the format or checksum, so a checksum-valid unknown GSTIN costs
 * exactly one registry lookup and reveals nothing about its neighbours.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/domain/gstin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/domain/gstin")>();
  return { ...actual, nearMatchCandidates: vi.fn(actual.nearMatchCandidates) };
});
vi.mock("@/domain/udyam", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/domain/udyam")>();
  return { ...actual, nearMatchUdyam: vi.fn(actual.nearMatchUdyam) };
});

import { nearMatchCandidates, isValidGstin } from "@/domain/gstin";
import { nearMatchUdyam } from "@/domain/udyam";
import { POST as gstinLookup } from "@/app/api/lookup/gstin/route";
import { POST as udyamLookup } from "@/app/api/lookup/udyam/route";
import { _resetMemoryRateLimits } from "@/server/ratelimit";

function req(path: string, body: unknown): NextRequest {
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.77" },
    body: JSON.stringify(body),
  });
}

describe("Near-match only for inputs that fail the format or checksum (R-4)", () => {
  beforeEach(() => {
    _resetMemoryRateLimits();
    vi.mocked(nearMatchCandidates).mockClear();
    vi.mocked(nearMatchUdyam).mockClear();
  });

  it("checksum-valid unknown GSTIN → NOT_VERIFIED and no neighbour probing", async () => {
    expect(isValidGstin("27AAPFU0939F1ZV")).toBe(true);
    const res = await gstinLookup(req("/api/lookup/gstin", { gstin: "27AAPFU0939F1ZV" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: false, code: "NOT_VERIFIED" });
    expect(nearMatchCandidates).not.toHaveBeenCalled();
  });

  it("checksum-valid known GSTIN → hit, no neighbour probing", async () => {
    const res = await gstinLookup(req("/api/lookup/gstin", { gstin: "03PJNXS4821G1ZB" }));
    expect((await res.json()).ok).toBe(true);
    expect(nearMatchCandidates).not.toHaveBeenCalled();
  });

  it("1-character typo with a bad checksum → DID_YOU_MEAN (masked + trade name + city)", async () => {
    expect(isValidGstin("32TTNXB7384T1ZA")).toBe(false);
    const res = await gstinLookup(req("/api/lookup/gstin", { gstin: "32TTNXB7384T1ZA" }));
    const json = await res.json();
    expect(json).toEqual({
      ok: false,
      code: "DID_YOU_MEAN",
      suggestion: { tradeName: "Balaji Dental Care LLP", city: "Kochi", masked: "32•••••••••T1ZW" },
    });
    expect(nearMatchCandidates).toHaveBeenCalledTimes(1);
  });

  it("format-valid unknown Udyam → NOT_VERIFIED and no neighbour probing", async () => {
    // One digit off a registry entry (UDYAM-KL-00-3078801), but format-valid: no hint given.
    const res = await udyamLookup(req("/api/lookup/udyam", { udyam: "UDYAM-KL-00-3078802" }));
    expect(await res.json()).toEqual({ ok: false, code: "NOT_VERIFIED" });
    expect(nearMatchUdyam).not.toHaveBeenCalled();
  });

  it("format-invalid Udyam (letter O for a zero) → DID_YOU_MEAN", async () => {
    const res = await udyamLookup(req("/api/lookup/udyam", { udyam: "UDYAM-KL-00-3O78801" }));
    const json = await res.json();
    expect(json.code).toBe("DID_YOU_MEAN");
    expect(json.suggestion.masked).toBe("UDYAM-KL-••-••••801");
    expect(nearMatchUdyam).toHaveBeenCalledTimes(1);
  });
});
