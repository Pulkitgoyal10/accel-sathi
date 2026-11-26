// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from "vitest";
import { _resetCacheForTests, invalidate } from "@/server/cache";
import { _setRedisForTests } from "@/server/redis";
import { getCatalogue } from "@/server/data";
import { getTodayCounts, istDay, recordOrder, _resetDemandMemory } from "@/server/demandSignal";
import { loadListingExtras, type ListingRow } from "@/server/productListing";
import { warmRedis } from "../../scripts/seed/redis-warm";
import { makeConfig } from "../../scripts/seed/config";
import { buildProductContent } from "../../scripts/seed/product-content";
import { TEST_PII_KEY } from "../helpers/pg";

const catalogue = getCatalogue();
const cfg = makeConfig({ scale: 0.05, piiKey: TEST_PII_KEY, docAnchor: new Date("2026-07-15T00:00:00Z") });
const rows = JSON.parse(JSON.stringify(buildProductContent(cfg))) as ListingRow[];

beforeEach(() => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  _setRedisForTests(null);
  _resetCacheForTests();
  _resetDemandMemory();
});

describe("listing content loader", () => {
  it("returns a card per catalogue product from one load, then serves the cache", async () => {
    const loader = vi.fn(async () => rows);
    const first = await loadListingExtras(catalogue, loader);
    const second = await loadListingExtras(catalogue, loader);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
    expect(Object.keys(first)).toHaveLength(25);
    expect(first.P23.content!.hi.highlights.join(" ")).toMatch(/कैमरा/);
    expect(first.P23.image.src).toBe("/products/P23/1.webp");
    expect(first.P23.image.blur).toMatch(/^data:image\/webp;base64,/);
    // the cards do not carry descriptions or FAQs
    expect(Object.keys(first.P23.content!.en).sort()).toEqual(["headline", "highlights"]);
  });

  it("invalidating one product's tag reloads the listing", async () => {
    const loader = vi.fn(async () => rows);
    await loadListingExtras(catalogue, loader);
    await invalidate("product:P07");
    await loadListingExtras(catalogue, loader);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("retries one dropped connection", async () => {
    const loader = vi.fn(async (): Promise<ListingRow[]> => rows).mockRejectedValueOnce(new Error("dropped"));
    await expect(loadListingExtras(catalogue, loader)).resolves.toHaveProperty("P01");
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("a load that fails twice throws and is not cached", async () => {
    const loader = vi
      .fn(async (): Promise<ListingRow[]> => rows)
      .mockRejectedValueOnce(new Error("down"))
      .mockRejectedValueOnce(new Error("down"));
    await expect(loadListingExtras(catalogue, loader)).rejects.toThrow("down");
    await expect(loadListingExtras(catalogue, loader)).resolves.toHaveProperty("P01");
  });

  it("a product with no content document still gets a card with its photo", async () => {
    const out = await loadListingExtras(catalogue, async () => rows.filter((r) => r.productId !== "P05"));
    expect(out.P05).toEqual({ content: null, image: { src: "/products/P05/1.webp", blur: null } });
  });
});

describe("'orders today' counts", () => {
  const order = (ts: string, productIds = ["P01", "P23"]) => ({ segment: "micro", productIds, ts });

  it("counts only orders from today's IST date", async () => {
    const now = new Date("2026-11-26T10:00:00.000Z");
    await recordOrder(order("2026-11-26T09:00:00.000Z"));
    await recordOrder(order("2026-11-26T09:30:00.000Z", ["P23", "P23"])); // one order counts a product once
    await recordOrder(order("2026-11-24T09:00:00.000Z"));
    expect(await getTodayCounts(now)).toEqual({ P01: 1, P23: 2 });
  });

  it("the day changes at midnight IST, not UTC", () => {
    expect(istDay(new Date("2026-11-26T18:29:59.000Z"))).toBe("2026-11-26");
    expect(istDay(new Date("2026-11-26T18:30:00.000Z"))).toBe("2026-11-27");
  });

  it("the seed warm-up never writes the today counters, so seeded orders are not shown as today's", async () => {
    const written: string[] = [];
    const fake = {
      del: async () => 0,
      zadd: async (key: string) => written.push(key),
      rpush: async (key: string) => written.push(key),
      expire: async () => 1,
      scan: async (): Promise<[number, string[]]> => [0, []],
    };
    await warmRedis(fake, cfg, [
      {
        status: "ACTIVE",
        createdAt: cfg.today,
        profile: { segment: "micro" },
        priced: { items: [{ productId: "P01" }] },
      } as never,
    ]);
    expect(written).toContain("sathi:pop:micro");
    expect(written.filter((k) => k.startsWith("sathi:pop:day:"))).toEqual([]);
  });
});
