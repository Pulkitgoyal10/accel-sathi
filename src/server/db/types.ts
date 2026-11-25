import type { PgDatabase } from "drizzle-orm/pg-core";

/**
 * Any Drizzle Postgres database: Neon (HTTP) in the app, PGlite in tests. The query-result and schema
 * type parameters are deliberately `any`: the callers only use query-builder methods common to both drivers.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPgDb = PgDatabase<any, any, any>;
