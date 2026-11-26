/**
 * Seed orchestrator.  npm run db:seed [-- --target=dev|prod]
 * Idempotent: deterministic ids + ON CONFLICT DO NOTHING / upserts. SEED_SCALE scales counts only.
 * Prod refuses unless ALLOW_PROD_SEED=yes is set in the same command.
 */
import { makeConfig } from "./config";
import { connect, loadLocalEnv, parseTarget } from "./connect";
import { seedAll } from "./load";
import { buildWorld } from "./world";

async function main() {
  const target = parseTarget(process.argv.slice(2));
  loadLocalEnv();
  const cfg = makeConfig();
  if (cfg.usingDemoKey) console.warn("PII_ENC_KEY is not set: seeded hashes use the fixed demo key. Re-run demo:reset after setting it.");
  const t0 = Date.now();
  const conn = await connect(target);
  try {
    console.log(`Seeding ${target} (scale ${cfg.scale})...`);
    const world = buildWorld(cfg);
    console.log(`Built ${world.orders.length} orders, ${world.events.length} events in ${Date.now() - t0} ms`);
    await seedAll({ pg: conn.pg, mongo: conn.mongo, redis: conn.redis, world, log: console.log });
    console.log(`db:seed OK in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } finally {
    await conn.close();
  }
}

main().catch((e: unknown) => {
  console.error("db:seed failed:", e instanceof Error ? e.message : "error");
  process.exit(1);
});
