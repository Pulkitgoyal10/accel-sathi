// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/pg";
import { insertPostgres } from "../../scripts/seed/load";
import { buildWorld } from "../../scripts/seed/world";
import { makeConfig } from "../../scripts/seed/config";
import { testConfig } from "./helpers";

const TABLES = [
  "users", "business_profiles", "consents", "saved_quotes", "orders", "order_items", "order_events", "payments",
  "notifications", "kyc_cases", "handoffs", "events", "daily_funnel_stats", "audit_log",
];

async function fingerprint(world = buildWorld(testConfig())) {
  const pg = await createTestDb();
  await insertPostgres(pg.db as never, world);
  const out: Record<string, string> = {};
  for (const t of TABLES) {
    const rows = (await pg.client.query(`select * from ${t} order by id`)).rows;
    out[t] = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  }
  await pg.close();
  return out;
}

describe("determinism", () => {
  it("two seeds into PGlite produce identical hashes of every table", async () => {
    expect(await fingerprint()).toEqual(await fingerprint());
  }, 120_000);

  it("the in-memory world is identical, including Mongo documents", () => {
    const a = JSON.stringify(buildWorld(testConfig()), (_k, v) => (typeof v === "bigint" ? String(v) : v));
    const b = JSON.stringify(buildWorld(testConfig()), (_k, v) => (typeof v === "bigint" ? String(v) : v));
    expect(a).toBe(b);
  });

  it("a different seed gives different data (so the test can fail)", () => {
    const a = buildWorld(testConfig());
    const b = buildWorld(makeConfig({ scale: 0.05, seed: 1, piiKey: testConfig().piiKey, docAnchor: testConfig().docAnchor }));
    expect(JSON.stringify(a.orders)).not.toBe(JSON.stringify(b.orders));
  });
});

describe("seed scripts and the app use the same key", () => {
  it("db:seed and demo:reset load .env.local before they build the seed config", () => {
    for (const file of ["scripts/seed/index.ts", "scripts/demo-reset.ts"]) {
      const src = readFileSync(file, "utf8");
      const load = src.indexOf("  loadLocalEnv();");
      expect(load, file).toBeGreaterThan(-1);
      expect(load, file).toBeLessThan(src.indexOf("makeConfig();"));
    }
  });
});
