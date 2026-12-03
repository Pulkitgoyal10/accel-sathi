import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { _resetMemoryRateLimits, checkRateLimit, RATE_LIMITS } from "@/server/ratelimit";
import { readLimit } from "@/server/account/readRoute";

const ip = "203.0.113.7";
const get = () => new NextRequest("http://localhost/api/account/notifications", { headers: { "x-forwarded-for": ip } });

describe("account reads have their own rate limit", () => {
  beforeEach(() => _resetMemoryRateLimits());

  it("using up account reads leaves the writes budget (verify, order) untouched", async () => {
    for (let i = 0; i < RATE_LIMITS.accountRead.max; i++) expect(await readLimit(get())).toBeNull();
    expect((await readLimit(get()))?.status).toBe(429);
    const writes = await checkRateLimit(ip, "writes");
    expect(writes.success).toBe(true);
    expect(writes.remaining).toBe(RATE_LIMITS.writes.max - 1);
  });

  it("using up writes does not block account reads", async () => {
    for (let i = 0; i < RATE_LIMITS.writes.max; i++) await checkRateLimit(ip, "writes");
    expect((await checkRateLimit(ip, "writes")).success).toBe(false);
    expect(await readLimit(get())).toBeNull();
  });
});
