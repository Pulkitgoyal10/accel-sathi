// @vitest-environment node
import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../../src/middleware";

const run = (method: string, path: string, headers: Record<string, string> = {}) =>
  middleware(new NextRequest(`http://localhost:3000${path}`, { method, headers: { host: "localhost:3000", ...headers } }));

const ROUTES = ["/api/account/otp/send", "/api/account/otp/verify", "/api/auth/sign-in/anonymous", "/api/auth/sign-out", "/api/order", "/journey"];

describe("origin check on mutating requests", () => {
  it.each(ROUTES)("refuses a cross-origin POST to %s", (path) => {
    expect(run("POST", path, { origin: "https://evil.example" }).status).toBe(403);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])("refuses %s with a cookie and no Origin", (method) => {
    expect(run(method, "/api/account/journey-state", { cookie: "better-auth.session_token=x" }).status).toBe(403);
  });

  it("refuses a cross-site or same-site POST with no Origin", () => {
    for (const site of ["cross-site", "same-site"]) {
      expect(run("POST", "/api/auth/sign-out", { "sec-fetch-site": site }).status).toBe(403);
    }
  });

  it("refuses Origin: null as invalid", () => {
    expect(run("POST", "/api/auth/sign-out", { origin: "null" }).status).toBe(400);
  });

  it("allows a same-origin POST, with or without a cookie", () => {
    expect(run("POST", "/api/order", { origin: "http://localhost:3000", cookie: "a=b" }).status).toBe(200);
    expect(run("POST", "/api/order", { origin: "http://localhost:3000" }).status).toBe(200);
  });

  it("allows a script with neither cookie nor Origin: it has no session to abuse", () => {
    expect(run("POST", "/api/verify").status).toBe(200);
  });

  it("leaves ordinary page navigation alone, and keeps the CSP", () => {
    const res = run("GET", "/journey", { cookie: "a=b" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(res.headers.get("content-security-policy")).toContain("connect-src 'self'");
  });
});
