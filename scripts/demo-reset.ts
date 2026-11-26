/**
 * npm run demo:reset: restore the exact seeded state.
 * Deletes source='seed' rows (and seeded sessions via cascade) and seeded Mongo docs, clears the demand-signal
 * and cache:* Redis keys, then re-seeds. Run before every rehearsal and the live demo.
 */
import { makeConfig } from "./seed/config";
import { connect, loadLocalEnv, parseTarget } from "./seed/connect";
import { clearRedis } from "./seed/redis-warm";
import { resetSeeded, seedAll } from "./seed/load";
import { buildWorld } from "./seed/world";

async function main() {
  const target = parseTarget(process.argv.slice(2));
  loadLocalEnv();
  const cfg = makeConfig();
  const t0 = Date.now();
  const conn = await connect(target);
  try {
    console.log(`Resetting ${target}...`);
    const world = buildWorld(cfg);
    await resetSeeded(conn.pg, conn.mongo, console.log);
    if (conn.redis) console.log(`  redis: cleared ${await clearRedis(conn.redis)} keys`);
    await seedAll({ pg: conn.pg, mongo: conn.mongo, redis: conn.redis, world, log: console.log });
    const secs = (Date.now() - t0) / 1000;
    console.log(`demo:reset OK in ${secs.toFixed(1)} s${secs > 60 ? "  (OVER the 60 s budget)" : ""}`);
    if (secs > 60) process.exitCode = 2;
  } finally {
    await conn.close();
  }
}

main().catch((e: unknown) => {
  console.error("demo:reset failed:", e instanceof Error ? e.message : "error");
  process.exit(1);
});
