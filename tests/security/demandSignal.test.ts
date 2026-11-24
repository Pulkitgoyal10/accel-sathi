// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { DemandEventSchema, recordOrder, getFeed, _resetDemandMemory, _rawMemoryFeed } from "@/server/demandSignal";

/**
 * The demand signal must never carry personal or business identifiers.
 * If someone widens DemandEventSchema, these tests must fail loudly.
 */
const GSTIN_RE = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/i;
const ALLOWED_KEYS = ["productIds", "segment", "ts"];

const valid = { segment: "micro", productIds: ["P01", "P07"], ts: "2026-11-24T10:00:00.000Z" };

describe("demand signal: privacy allowlist", () => {
  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    _resetDemandMemory();
  });

  it("accepts exactly the allowlisted shape", () => {
    expect(DemandEventSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["gstin", "03PJNXS4821G1ZB"],
    ["tradeName", "Saffron Bakers"],
    ["legalName", "Sneha Rao"],
    ["phone", "9876543210"],
    ["email", "a@b.in"],
    ["signatoryId", "K03"],
    ["pan", "ABCDE1234F"],
    ["city", "Ludhiana"],
    ["ip", "203.0.113.195"],
  ])("REJECTS an event with extra key %s", async (key, value) => {
    const bad = { ...valid, [key]: value };
    expect(DemandEventSchema.safeParse(bad).success).toBe(false);
    expect(await recordOrder(bad)).toBe(false);
    expect(await getFeed(20)).toEqual([]);
    expect(_rawMemoryFeed()).toEqual([]);
  });

  it("rejects malformed segments, product IDs and timestamps", () => {
    expect(DemandEventSchema.safeParse({ ...valid, segment: "retail" }).success).toBe(false);
    expect(DemandEventSchema.safeParse({ ...valid, productIds: ["03PJNXS4821G1ZB"] }).success).toBe(false);
    expect(DemandEventSchema.safeParse({ ...valid, productIds: ["P1"] }).success).toBe(false);
    expect(DemandEventSchema.safeParse({ ...valid, productIds: [] }).success).toBe(false);
    expect(DemandEventSchema.safeParse({ ...valid, ts: "yesterday" }).success).toBe(false);
  });

  it("a stored event has exactly the allowlisted keys and matches no GSTIN pattern", async () => {
    expect(await recordOrder(valid)).toBe(true);
    const raw = _rawMemoryFeed();
    expect(raw).toHaveLength(1);
    const stored = JSON.parse(raw[0]) as Record<string, unknown>;
    expect(Object.keys(stored).sort()).toEqual(ALLOWED_KEYS);
    expect(GSTIN_RE.test(raw[0])).toBe(false);
  });

  it("the schema's key list is the allowlist (fails if the schema is widened)", () => {
    expect(Object.keys(DemandEventSchema.shape).sort()).toEqual(ALLOWED_KEYS);
  });
});
