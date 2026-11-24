// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseCatalogue, type Product } from "@/domain/catalogue";
import { buildBundle, type LeadProfileWithDevices } from "@/domain/bundle";
import {
  recordOrder,
  getPopularity,
  getFeed,
  demandSource,
  _resetDemandMemory,
} from "@/server/demandSignal";

const ev = (segment: string, productIds: string[], ts = "2026-11-24T10:00:00.000Z") => ({ segment, productIds, ts });

function clearUpstashEnv() {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
}

describe("demand signal (in-memory)", () => {
  beforeEach(() => {
    clearUpstashEnv();
    _resetDemandMemory();
  });

  it("reports memory as its source without Upstash env", () => {
    expect(demandSource()).toBe("memory");
  });

  it("popularity round trip: counts per product, per segment", async () => {
    await recordOrder(ev("micro", ["P01", "P07"]));
    await recordOrder(ev("micro", ["P01"]));
    await recordOrder(ev("prof", ["P02"]));
    expect(await getPopularity("micro")).toEqual({ P01: 2, P07: 1 });
    expect(await getPopularity("prof")).toEqual({ P02: 1 });
  });

  it("counts a product once per order even if listed twice", async () => {
    await recordOrder(ev("micro", ["P01", "P01"]));
    expect(await getPopularity("micro")).toEqual({ P01: 1 });
  });

  it("returns {} for an unknown or missing segment", async () => {
    expect(await getPopularity(undefined)).toEqual({});
    expect(await getPopularity("retail")).toEqual({});
  });

  it("feed is newest first, capped at 50 stored and at the requested limit", async () => {
    for (let i = 0; i < 60; i++) {
      await recordOrder(ev("micro", ["P01"], `2026-11-24T10:00:${String(i).padStart(2, "0")}.000Z`));
    }
    const feed = await getFeed(20);
    expect(feed).toHaveLength(20);
    expect(feed[0].ts).toBe("2026-11-24T10:00:59.000Z");
    expect(await getFeed(100)).toHaveLength(50);
  });

  it("recordOrder never throws, even on garbage input", async () => {
    await expect(recordOrder(null)).resolves.toBe(false);
    await expect(recordOrder("x")).resolves.toBe(false);
  });

  it("falls back to empty results when Redis is unreachable", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "http://127.0.0.1:1";
    process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
    vi.resetModules();
    const fresh = await import("@/server/demandSignal");
    expect(fresh.demandSource()).toBe("redis");
    expect(await fresh.recordOrder(ev("micro", ["P01"]))).toBe(false);
    expect(await fresh.getPopularity("micro")).toEqual({});
    expect(await fresh.getFeed(20)).toEqual([]);
    clearUpstashEnv();
  });
});

describe("demand signal changes ranking", () => {
  const catPath = path.resolve(__dirname, "../../src/server/data/catalogue.json");
  const catalogue: Product[] = parseCatalogue(JSON.parse(fs.readFileSync(catPath, "utf8")));
  const micro: LeadProfileWithDevices = {
    cityTier: 2, employeeCount: 5, numSites: 1, hasGstin: false, gstinStatus: null, segment: "micro",
  };

  beforeEach(() => {
    clearUpstashEnv();
    _resetDemandMemory();
  });

  it("recorded orders raise a product's closeness in its slot", async () => {
    const closeness = (b: ReturnType<typeof buildBundle>) =>
      b.ranking!.broadband.find(r => r.productId === "P01")!.closeness;

    const before = buildBundle(micro, { categories: ["Connectivity"] }, {
      catalogue, popularity: await getPopularity("micro"),
    });
    for (let i = 0; i < 20; i++) await recordOrder(ev("micro", ["P01"]));
    const after = buildBundle(micro, { categories: ["Connectivity"] }, {
      catalogue, popularity: await getPopularity("micro"),
    });
    expect(closeness(after)).toBeGreaterThan(closeness(before));
  });

  it("orders from another segment do not affect this segment", async () => {
    for (let i = 0; i < 20; i++) await recordOrder(ev("prof", ["P01"]));
    expect(await getPopularity("micro")).toEqual({});
  });
});
