import "server-only";
import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb as getPg } from "./db/client";
import { getDb as getMongo } from "./mongo/client";
import { getRedis } from "./redis";
import { getCacheStats } from "./cache";
import { loadTestEnabled, storeOps } from "./loadtest";

/** The token a caller must send in x-health-token: sha256 hex of TOKEN_SECRET. Null if unset. */
export function expectedHealthToken(): string | null {
  const secret = process.env.TOKEN_SECRET;
  if (!secret) return null;
  return crypto.createHash("sha256").update(secret).digest("hex");
}

export function isHealthTokenValid(provided: string | null): boolean {
  const expected = expectedHealthToken();
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

interface Check {
  status: "ok" | "error" | "not_configured";
  latencyMs?: number;
  version?: string;
}

async function timed(fn: () => Promise<string | undefined>): Promise<Check> {
  const t0 = performance.now();
  try {
    const version = await fn();
    return { status: "ok", latencyMs: Math.round(performance.now() - t0), ...(version ? { version } : {}) };
  } catch {
    // No error text: it could contain connection details.
    return { status: "error", latencyMs: Math.round(performance.now() - t0) };
  }
}

export async function deepHealth() {
  const [postgres, mongo, redis] = await Promise.all([
    process.env.DATABASE_URL
      ? timed(async () => {
          const r = await getPg().execute(sql`select split_part(version(), ' ', 2) as v`);
          return String((r.rows[0] as { v?: string } | undefined)?.v ?? "");
        })
      : Promise.resolve<Check>({ status: "not_configured" }),
    process.env.MONGODB_URI
      ? timed(async () => {
          const db = await getMongo();
          await db.command({ ping: 1 });
          const info = await db.admin().command({ buildInfo: 1 });
          return String(info.version ?? "");
        })
      : Promise.resolve<Check>({ status: "not_configured" }),
    getRedis()
      ? timed(async () => {
          await getRedis()!.ping();
          return undefined;
        })
      : Promise.resolve<Check>({ status: "not_configured" }),
  ]);
  const stats = getCacheStats();
  return {
    ok: [postgres, mongo, redis].every((c) => c.status !== "error"),
    postgres,
    mongo,
    redis,
    cache: { ...stats, hitRate: stats.hitRate === null ? null : Math.round(stats.hitRate * 1000) / 1000 },
    ...(loadTestEnabled() ? { storeOps: { ...storeOps } } : {}),
    versions: { app: "0.1.0", node: process.version, next: process.env.NEXT_RUNTIME ?? "nodejs" },
  };
}
