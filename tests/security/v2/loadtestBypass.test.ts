import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { isLoadTestRequest, LOADTEST_HEADER } from "@/server/loadtest";
import { getClientIp } from "@/server/ratelimit";

const secret = "test-secret-for-loadtest";
const token = createHmac("sha256", secret).update("accel-sathi-loadtest-v1").digest("hex");
const req = (value: string) =>
  new NextRequest("http://localhost/api/quote", { headers: { [LOADTEST_HEADER]: value, "x-forwarded-for": "203.0.113.9" } });

afterEach(() => vi.unstubAllEnvs());

describe("V11: the load-test allow-list cannot weaken real rate limits", () => {
  it("is ignored unless the server was started with LOADTEST=1", () => {
    vi.stubEnv("TOKEN_SECRET", secret);
    vi.stubEnv("LOADTEST", "");
    expect(isLoadTestRequest(req(token).headers)).toBe(false);
    expect(getClientIp(req(token))).toBe("203.0.113.9");
  });
  it("is ignored on a Vercel production deployment", () => {
    vi.stubEnv("TOKEN_SECRET", secret);
    vi.stubEnv("LOADTEST", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(getClientIp(req(token))).toBe("203.0.113.9");
  });
  it("refuses a wrong token", () => {
    vi.stubEnv("TOKEN_SECRET", secret);
    vi.stubEnv("LOADTEST", "1");
    expect(getClientIp(req("0".repeat(64)))).toBe("203.0.113.9");
  });
  it("gives a signed request its own bucket when enabled", () => {
    vi.stubEnv("TOKEN_SECRET", secret);
    vi.stubEnv("LOADTEST", "1");
    expect(getClientIp(req(token))).toMatch(/^loadtest:/);
  });
});
