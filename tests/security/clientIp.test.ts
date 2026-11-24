// @vitest-environment node
/**
 * R3 / finding R-8: the rate-limit key prefers Vercel's own client-IP header, which a caller
 * can't set, over x-forwarded-for. See the trust assumption on getClientIp.
 */
import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { getClientIp } from "@/server/ratelimit";

function withHeaders(headers: Record<string, string>): NextRequest {
  return new NextRequest(new URL("/api/lookup/gstin", "http://localhost:3000"), { method: "POST", headers });
}

describe("getClientIp order of precedence (R-8)", () => {
  it("x-vercel-forwarded-for wins over x-forwarded-for and x-real-ip", () => {
    expect(getClientIp(withHeaders({
      "x-vercel-forwarded-for": "203.0.113.9",
      "x-forwarded-for": "198.51.100.1, 10.0.0.1",
      "x-real-ip": "192.0.2.7",
    }))).toBe("203.0.113.9");
  });

  it("a spoofed x-forwarded-for does not change the key when x-vercel-forwarded-for is present", () => {
    const a = getClientIp(withHeaders({ "x-vercel-forwarded-for": "203.0.113.9", "x-forwarded-for": "1.1.1.1" }));
    const b = getClientIp(withHeaders({ "x-vercel-forwarded-for": "203.0.113.9", "x-forwarded-for": "2.2.2.2" }));
    expect(a).toBe(b);
  });

  it("takes the first entry of a multi-value x-vercel-forwarded-for", () => {
    expect(getClientIp(withHeaders({ "x-vercel-forwarded-for": " 203.0.113.9 , 10.0.0.2" }))).toBe("203.0.113.9");
  });

  it("without the Vercel header, uses the first x-forwarded-for entry (local E2E path)", () => {
    expect(getClientIp(withHeaders({
      "x-forwarded-for": " 198.51.100.1 , 10.0.0.1",
      "x-real-ip": "192.0.2.7",
    }))).toBe("198.51.100.1");
  });

  it("then x-real-ip", () => {
    expect(getClientIp(withHeaders({ "x-real-ip": " 192.0.2.7 " }))).toBe("192.0.2.7");
  });

  it("empty headers fall through to the next source, then to 127.0.0.1", () => {
    expect(getClientIp(withHeaders({ "x-vercel-forwarded-for": " ", "x-forwarded-for": "198.51.100.1" }))).toBe("198.51.100.1");
    expect(getClientIp(withHeaders({ "x-forwarded-for": ",", "x-real-ip": "192.0.2.7" }))).toBe("192.0.2.7");
    expect(getClientIp(withHeaders({}))).toBe("127.0.0.1");
  });
});
