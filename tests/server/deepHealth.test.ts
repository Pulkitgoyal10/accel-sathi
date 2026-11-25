// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { _setRedisForTests } from "../../src/server/redis";
import { _resetMemoryRateLimits } from "../../src/server/ratelimit";

const SECRET = "x".repeat(40);
const token = crypto.createHash("sha256").update(SECRET).digest("hex");
const req = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost${path}`, { headers: { "x-forwarded-for": `9.9.9.${Math.floor(Math.random() * 250)}`, ...headers } });

let GET: (r: NextRequest) => Promise<Response>;
beforeEach(async () => {
  _resetMemoryRateLimits();
  vi.stubEnv("TOKEN_SECRET", SECRET);
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("MONGODB_URI", "");
  _setRedisForTests({ ping: async () => "PONG" } as never);
  GET = (await import("../../src/app/api/health/route")).GET;
});
afterEach(() => {
  vi.unstubAllEnvs();
  _setRedisForTests(undefined);
});

describe("/api/health", () => {
  it("normal health is unchanged", async () => {
    const body = await (await GET(req("/api/health"))).json();
    expect(body).toMatchObject({ ok: true, status: "healthy", version: "0.1.0", demoMode: true });
    expect(body.redis).toBeUndefined();
  });

  it("deep=1 without or with a wrong token is 404", async () => {
    expect((await GET(req("/api/health?deep=1"))).status).toBe(404);
    expect((await GET(req("/api/health?deep=1", { "x-health-token": "nope" }))).status).toBe(404);
    expect((await GET(req("/api/health?deep=1", { "x-health-token": SECRET }))).status).toBe(404); // raw secret is not the token
  });

  it("deep=1 with the right token reports each store", async () => {
    const res = await GET(req("/api/health?deep=1", { "x-health-token": token }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.redis.status).toBe("ok");
    expect(typeof body.redis.latencyMs).toBe("number");
    expect(body.postgres.status).toBe("not_configured");
    expect(body.mongo.status).toBe("not_configured");
    expect(body.cache).toHaveProperty("hitRate");
    expect(body.versions.app).toBe("0.1.0");
  });

  it("reports a failing store without leaking error text", async () => {
    _setRedisForTests({ ping: async () => { throw new Error("secret-host.example"); } } as never);
    const res = await GET(req("/api/health?deep=1", { "x-health-token": token }));
    const text = JSON.stringify(await res.json());
    expect(text).toContain('"error"');
    expect(text).not.toContain("secret-host");
  });
});
