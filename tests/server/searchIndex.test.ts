// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { _resetCacheForTests } from "@/server/cache";
import { _setRedisForTests } from "@/server/redis";
import { getCatalogue } from "@/server/data";
import { buildSearchData, type SearchRow } from "@/server/searchIndex";
import { searchIndexSchema } from "@/lib/searchIndexContract";
import { GET } from "@/app/api/search-index/route";
import { makeConfig } from "../../scripts/seed/config";
import { buildProductContent } from "../../scripts/seed/product-content";
import { TEST_PII_KEY } from "../helpers/pg";

const catalogue = getCatalogue();
const cfg = makeConfig({ scale: 0.05, piiKey: TEST_PII_KEY, docAnchor: new Date("2026-07-15T00:00:00Z") });
const rows = JSON.parse(JSON.stringify(buildProductContent(cfg))) as SearchRow[];

beforeEach(() => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.MONGODB_URI;
  _setRedisForTests(null);
  _resetCacheForTests();
});

describe("search index", () => {
  it("has every product and its questions in the asked language, and no prices", async () => {
    const data = searchIndexSchema.parse(await buildSearchData(catalogue, "hi", async () => rows));
    expect(data.products).toHaveLength(25);
    expect(data.faqs).toHaveLength(125);
    expect(data.contentAvailable).toBe(true);
    expect(data.faqs[0].q).toMatch(/[ऀ-ॿ]/);
    expect(JSON.stringify(data)).not.toMatch(/price(Min|Max)?InrPerMonth|oneTimeSetupInr|₹/);
  });

  it("without the content store it still lists the products and says so", async () => {
    const loader = vi.fn(async (): Promise<SearchRow[]> => {
      throw new Error("down");
    });
    const data = await buildSearchData(catalogue, "en", loader);
    expect(loader).toHaveBeenCalledTimes(2); // one retry
    expect(data).toMatchObject({ contentAvailable: false, faqs: [] });
    expect(data.products).toHaveLength(25);
  });

  it("the route accepts only a known language, and is rate limited and uncached", async () => {
    const call = (qs: string, ip = "203.0.113.7") =>
      GET(new NextRequest(`http://localhost/api/search-index${qs}`, { headers: { "x-forwarded-for": ip } }));
    for (const bad of ["", "?lang=fr", "?lang=en&q=x", "?lang=EN"]) expect((await call(bad)).status, bad).toBe(400);
    const ok = await call("?lang=en");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toContain("no-store");
    expect(searchIndexSchema.safeParse(await ok.json()).success).toBe(true);
    let last = 200;
    for (let i = 0; i < 40; i++) last = (await call("?lang=en", "203.0.113.99")).status;
    expect(last).toBe(429);
  }, 30_000);
});
