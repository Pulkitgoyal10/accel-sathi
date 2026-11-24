import "server-only";

import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

export type RateLimitCategory = "lookups" | "ai" | "writes" | "feed";

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
}

// Limits per minute
export const RATE_LIMITS: Record<RateLimitCategory, { max: number; windowMs: number }> = {
  lookups: { max: 10, windowMs: 60 * 1000 },
  ai:      { max: 20, windowMs: 60 * 1000 },
  writes:  { max: 30, windowMs: 60 * 1000 },
  feed:    { max: 30, windowMs: 60 * 1000 },
};

// In-Memory Fallback Map
interface MemoryEntry {
  timestamps: number[];
}
const memoryStore = new Map<string, MemoryEntry>();

/**
 * Returns a daily rotating salt to ensure raw IPs cannot be reversed from hashes.
 */
function getDailySalt(): string {
  const dayStr = new Date().toISOString().slice(0, 10);
  const secret = process.env.TOKEN_SECRET || "accel-sathi-salt-secret";
  return crypto.createHash("sha256").update(`${dayStr}:${secret}`).digest("hex");
}

/**
 * Generates an anonymized SHA-256 key from client IP and route category.
 * The raw IP is discarded immediately and never stored.
 */
export function hashClientKey(ip: string, category: RateLimitCategory): string {
  const salt = getDailySalt();
  return crypto.createHash("sha256").update(`${ip}:${category}:${salt}`).digest("hex");
}

/**
 * The client IP used only as a rate-limit key (hashed with a daily salt, never stored).
 *
 * Order of precedence: x-vercel-forwarded-for, then the first x-forwarded-for entry, then
 * x-real-ip, then 127.0.0.1.
 *
 * TRUST ASSUMPTION (docs/audit/JUDGE_SCORECARD.md R-8): this app is deployed on Vercel,
 * whose edge sets x-vercel-forwarded-for and OVERWRITES any client-sent x-forwarded-for,
 * so on Vercel neither header can be spoofed by the caller. Behind any other proxy that
 * appends to (rather than overwrites) x-forwarded-for, the first entry is client-chosen and
 * the rate limit can be dodged by rotating it; there, read the right-most untrusted hop
 * instead. Local E2E relies on this: it sends a random x-forwarded-for (and no
 * x-vercel-forwarded-for) to get a fresh bucket per test, which only works off Vercel.
 */
export function getClientIp(request: NextRequest): string {
  const firstEntry = (value: string | null): string | null => {
    const first = value?.split(",")[0]?.trim();
    return first ? first : null;
  };
  return (
    firstEntry(request.headers.get("x-vercel-forwarded-for")) ??
    firstEntry(request.headers.get("x-forwarded-for")) ??
    firstEntry(request.headers.get("x-real-ip")) ??
    "127.0.0.1"
  );
}

/**
 * Checks rate limit for a request.
 * Supports Upstash Redis if env vars exist; otherwise uses an in-memory sliding window.
 */
export async function checkRateLimit(
  clientIp: string,
  category: RateLimitCategory
): Promise<RateLimitResult> {
  const config = RATE_LIMITS[category];
  const hashedKey = hashClientKey(clientIp, category);
  const now = Date.now();

  // If Upstash Redis is configured in production
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    try {
      const { Redis } = await import("@upstash/redis");
      const { Ratelimit } = await import("@upstash/ratelimit");

      const redis = new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      });

      const ratelimit = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(config.max, "60 s"),
        prefix: `sathi:rl:${category}`,
      });

      const res = await ratelimit.limit(hashedKey);
      const resetSeconds = Math.max(1, Math.ceil((res.reset - now) / 1000));

      return {
        success: res.success,
        limit: config.max,
        remaining: res.remaining,
        resetSeconds,
      };
    } catch {
      // Fallback gracefully to in-memory store if Redis encounters an error
    }
  }

  // In-Memory Sliding Window
  let entry = memoryStore.get(hashedKey);
  if (!entry) {
    entry = { timestamps: [] };
    memoryStore.set(hashedKey, entry);
  }

  // Remove timestamps outside the sliding window
  const windowStart = now - config.windowMs;
  entry.timestamps = entry.timestamps.filter(ts => ts > windowStart);

  if (entry.timestamps.length >= config.max) {
    const oldestTimestamp = entry.timestamps[0];
    const resetMs = oldestTimestamp + config.windowMs - now;
    const resetSeconds = Math.max(1, Math.ceil(resetMs / 1000));

    return {
      success: false,
      limit: config.max,
      remaining: 0,
      resetSeconds,
    };
  }

  entry.timestamps.push(now);
  const remaining = config.max - entry.timestamps.length;
  const oldestTimestamp = entry.timestamps[0];
  const resetSeconds = Math.max(1, Math.ceil((oldestTimestamp + config.windowMs - now) / 1000));

  return {
    success: true,
    limit: config.max,
    remaining,
    resetSeconds,
  };
}

/**
 * Creates a standard HTTP 429 Too Many Requests response with Retry-After header.
 */
export function rateLimitResponse(result: RateLimitResult): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      code: "RATE_LIMITED",
      message: `Rate limit exceeded. Please wait ${result.resetSeconds} seconds before retrying.`,
      retryAfterSeconds: result.resetSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": result.resetSeconds.toString(),
        "Cache-Control": "no-store",
      },
    }
  );
}

/**
 * Helper to reset in-memory rate limits (used during tests).
 */
export function _resetMemoryRateLimits(): void {
  memoryStore.clear();
}
