import "server-only";
import type { AnyPgDb } from "./types";

/**
 * Runs several writes so that all happen or none does. Neon's HTTP driver has no interactive
 * transaction: its batch() sends the statements as one. PGlite (tests) uses a normal transaction.
 * So `build` may only create statements; none may depend on another's result.
 */
export async function atomically(db: AnyPgDb, build: (q: AnyPgDb) => PromiseLike<unknown>[]): Promise<void> {
  const batched = db as unknown as { batch?: (statements: PromiseLike<unknown>[]) => Promise<unknown> };
  if (typeof batched.batch === "function") {
    await batched.batch(build(db));
    return;
  }
  await db.transaction(async (tx) => {
    for (const statement of build(tx as unknown as AnyPgDb)) await statement;
  });
}
