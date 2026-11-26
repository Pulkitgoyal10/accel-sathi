import "server-only";

/**
 * Cost and abuse limits for every model call (V6a).
 * 1. A per-caller, per-minute limit (signed-in user ID or, for guests, the IP). The shared rate
 *    limiter hashes the key with a daily salt.
 * 2. A global daily cap counted in Redis (ai:cap:<date>), shared by all instances. Without Redis
 *    (or if it errors) each instance counts in memory, which is weaker: it resets on restart.
 * Hitting either one is not an error: the caller shows the deterministic template.
 */
import { getRedis } from "./redis";
import { checkRateLimit } from "./ratelimit";
import { logSafe } from "./logSafe";

const CAP_TTL_S = 2 * 24 * 60 * 60;
export const DEFAULT_AI_DAILY_CAP = 300;

let memory = { date: "", count: 0 };

const today = () => new Date().toISOString().slice(0, 10);
export const aiCapKey = (date = today()) => `ai:cap:${date}`;

function capValue(): number {
  const n = parseInt(process.env.AI_DAILY_CAP || "", 10);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_AI_DAILY_CAP;
}

function memoryCount(): { date: string; count: number } {
  const date = today();
  if (memory.date !== date) memory = { date, count: 0 };
  return memory;
}

/** Counts one call. Returns the day's count including this one. */
async function bump(): Promise<number> {
  const redis = getRedis();
  if (redis?.incr) {
    try {
      const key = aiCapKey();
      const n = await redis.incr(key);
      if (n === 1) await redis.expire(key, CAP_TTL_S);
      return n;
    } catch {
      logSafe.warn("AI cap: Redis unavailable, counting in memory");
    }
  }
  const m = memoryCount();
  m.count += 1;
  return m.count;
}

export type AiRefusal = "AI daily cap reached" | "AI per-minute limit reached";

/** Call right before a model request. null = go ahead (and the call is now counted). */
export async function admitAiCall(caller?: string): Promise<AiRefusal | null> {
  if (caller) {
    const rl = await checkRateLimit(caller, "aiCaller");
    if (!rl.success) return "AI per-minute limit reached";
  }
  const cap = capValue();
  if ((await bump()) > cap) {
    logSafe.warn(`AI daily cap of ${cap} reached. Falling back to template.`);
    return "AI daily cap reached";
  }
  return null;
}

/** Tests only: presets today's in-memory count. */
export function _setAiCountForTests(count = 0): void {
  memory = { date: today(), count };
}
