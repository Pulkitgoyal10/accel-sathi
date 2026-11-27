/** npm run loadtest:clean: hard-deletes the load-test accounts (loadtest-<n>@load.test) and their orders. Dev only. */
import { eq, inArray, sql } from "drizzle-orm";
import { deleteAccount } from "../src/server/account/deleteAccount";
import { parseContact } from "../src/server/auth/contact";
import * as s from "../src/server/db/schema";
import { connect, loadLocalEnv } from "./seed/connect";

async function main() {
  loadLocalEnv();
  const conn = await connect("dev");
  try {
    const hashes = Array.from({ length: 200 }, (_, i) => parseContact("email", `loadtest-${i + 1}@load.test`)!.hash);
    const users = await conn.pg.select({ id: s.users.id }).from(s.users).where(inArray(s.users.emailHash, hashes));
    for (const u of users) {
      // Account deletion leaves queued order messages behind (they hold only an order ID). Unsent
      // ones would slow every later relay run, so they go first.
      const orders = await conn.pg.select({ id: s.orders.id }).from(s.orders).where(eq(s.orders.userId, u.id));
      for (const o of orders) await conn.pg.delete(s.outbox).where(sql`${s.outbox.payload} ->> 'orderId' = ${o.id}`);
      await deleteAccount(conn.pg, u.id);
    }
    console.log(`loadtest:clean removed ${users.length} load-test accounts`);
  } finally {
    await conn.close();
  }
}

main().catch((e: unknown) => {
  console.error("loadtest:clean failed:", e instanceof Error ? e.message : "error");
  process.exit(1);
});
