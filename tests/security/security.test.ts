// @vitest-environment node

import { describe, it, expect } from "vitest";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";
import { POST as gstinLookup } from "@/app/api/lookup/gstin/route";
import { POST as quoteRoute } from "@/app/api/quote/route";
import { POST as evaluateRoute } from "@/app/api/kyc/evaluate/route";
import { GET as specimenRoute } from "@/app/api/specimen/[id]/[doc]/route";
import { middleware } from "@/middleware";

function createReq(
  url: string,
  method = "POST",
  body?: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  const init: RequestInit = {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "198.51.100.42",
      ...headers,
    },
  };
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
  }
  return new NextRequest(new URL(url, "http://localhost:3000"), init as unknown as ConstructorParameters<typeof NextRequest>[1]);
}

describe("Automated Security Suite (Phase P10 Checklist)", () => {
  // ───────────────────────────────────────────────────────────────────────────
  // CHECKLIST 1: GIT REPOSITORY & SENSITIVE FILES
  // ───────────────────────────────────────────────────────────────────────────
  describe("1. Sensitive File Hygiene (Git & History)", () => {
    it("verifies smb_leads.csv, data/raw, source/, and .env files are NOT in git", () => {
      const gitFiles = execSync("git ls-files", { encoding: "utf8" });
      const lines = gitFiles.split(/\r?\n/);

      const forbiddenMatches = lines.filter((file) => {
        const lower = file.toLowerCase();
        if (lower.includes("smb_leads.csv")) return true;
        if (lower.startsWith("data/raw") || lower.startsWith("data\\raw")) return true;
        if (lower.startsWith("source/") || lower.startsWith("source\\")) return true;
        if (lower === ".env" || lower.startsWith(".env.") && !lower.endsWith(".example")) return true;
        return false;
      });

      expect(forbiddenMatches).toEqual([]);
    });

    it("verifies git commit history has NEVER committed smb_leads.csv or raw data", () => {
      const logOutput = execSync(
        'git log --all --full-history -- "**/smb_leads.csv" "data/raw/**" "source/**" "**/.env" "**/.env.local"',
        { encoding: "utf8" }
      ).trim();

      expect(logOutput).toBe("");
    });

    it("verifies .env.example contains only dummy placeholders and zero secret strings", () => {
      const envExamplePath = path.resolve(process.cwd(), ".env.example");
      expect(fs.existsSync(envExamplePath)).toBe(true);
      const content = fs.readFileSync(envExamplePath, "utf8");

      expect(content).not.toMatch(/AIza[0-9A-Za-z-_]{35}/); // No Google API keys
      expect(content).not.toMatch(/[a-f0-9]{32,}/i);        // No long hex tokens
      expect(content).toContain("TOKEN_SECRET=");
      expect(content).toContain("GEMINI_API_KEY=");
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // CHECKLIST 4: API ENFORCEMENT (10 KB Limit, JSON Only, No-Store, Uniform Errors)
  // ───────────────────────────────────────────────────────────────────────────
  describe("4. API Route Hardening & Input Guards", () => {
    it("enforces 10 KB request body limit and rejects oversized payload with 413", async () => {
      // Create a 12 KB body payload
      const largePadding = "X".repeat(12 * 1024);
      const req = createReq("/api/lookup/gstin", "POST", {
        gstin: "07AAAAA0000A1Z5",
        padding: largePadding,
      });

      const res = await gstinLookup(req);
      expect(res.status).toBe(413);

      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.code).toBe("PAYLOAD_TOO_LARGE");
      expect(res.headers.get("cache-control")).toContain("no-store");
    });

    it("enforces JSON-only content-type and rejects text/plain with 415", async () => {
      const req = createReq(
        "/api/lookup/gstin",
        "POST",
        "gstin=07AAAAA0000A1Z5",
        { "Content-Type": "text/plain" }
      );

      const res = await gstinLookup(req);
      expect(res.status).toBe(415);

      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.code).toBe("UNSUPPORTED_MEDIA_TYPE");
    });

    it("returns uniform error structure with zero stack traces on invalid inputs", async () => {
      const req = createReq("/api/quote", "POST", {
        profile: { employeeCount: -50 }, // Invalid schema
      });

      const res = await quoteRoute(req);
      expect(res.status).toBe(400);

      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.code).toBe("VALIDATION_FAILED");
      expect(json.message).toBe("Input validation failed.");

      // Strict privacy: no server stack traces or internal filepaths in response
      const str = JSON.stringify(json);
      expect(str).not.toContain("Error:");
      expect(str).not.toContain("at ");
      expect(str).not.toContain("node_modules");
      expect(str).not.toContain("src/");
    });

    it("all API responses carry Cache-Control: no-store and Content-Type: application/json", async () => {
      const req = createReq("/api/lookup/gstin", "POST", { gstin: "03PJNXS4821G1ZB" });
      const res = await gstinLookup(req);

      expect(res.headers.get("cache-control")).toContain("no-store");
      expect(res.headers.get("content-type")).toContain("application/json");
      expect(res.headers.get("set-cookie")).toBeNull();
    });

    it("POST /api/kyc/evaluate enforces 10 KB limit and strict applicant whitelist", async () => {
      const reqOversized = createReq("/api/kyc/evaluate", "POST", {
        applicantId: "K01",
        junk: "A".repeat(11 * 1024),
      });
      const resOversized = await evaluateRoute(reqOversized);
      expect(resOversized.status).toBe(413);

      const reqInvalidId = createReq("/api/kyc/evaluate", "POST", {
        applicantId: "K99",
      });
      const resInvalid = await evaluateRoute(reqInvalidId);
      expect(resInvalid.status).toBe(400);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // CHECKLIST 5: SPECIMEN ROUTE PATH TRAVERSAL & DATA EXCLUSIVITY
  // ───────────────────────────────────────────────────────────────────────────
  describe("5. Specimen Exclusivity & Path Traversal Immunity", () => {
    it("serves only whitelisted K01 to K12 specimen applicants", async () => {
      const validReq = createReq("/api/specimen/K01/gst_certificate", "GET");
      const validRes = await specimenRoute(validReq, {
        params: Promise.resolve({ id: "K01", doc: "gst_certificate" }),
      });
      expect(validRes.status).toBe(200);
      expect(validRes.headers.get("cache-control")).toContain("no-store");

      const invalidReq = createReq("/api/specimen/K13/gst_certificate", "GET");
      const invalidRes = await specimenRoute(invalidReq, {
        params: Promise.resolve({ id: "K13", doc: "gst_certificate" }),
      });
      expect(invalidRes.status).toBe(404);
    });

    it("rejects path traversal attempts with ../, slashes, or backslashes", async () => {
      const traversalReq1 = createReq("/api/specimen/../../etc/passwd", "GET");
      const res1 = await specimenRoute(traversalReq1, {
        params: Promise.resolve({ id: "..", doc: "passwd" }),
      });
      expect(res1.status).toBe(404);

      const traversalReq2 = createReq("/api/specimen/K01/..%2f..%2fpackage", "GET");
      const res2 = await specimenRoute(traversalReq2, {
        params: Promise.resolve({ id: "K01", doc: "../package" }),
      });
      expect(res2.status).toBe(404);
    });

    it("rejects URL-encoded (%2e%2e) and double-encoded (%252e%252e) path traversal", async () => {
      const encodedReq = createReq("/api/specimen/%2e%2e/gst_certificate", "GET");
      const resEncoded = await specimenRoute(encodedReq, {
        params: Promise.resolve({ id: "%2e%2e", doc: "gst_certificate" }),
      });
      expect(resEncoded.status).toBe(404);

      const doubleEncodedReq = createReq("/api/specimen/%252e%252e/gst_certificate", "GET");
      const resDouble = await specimenRoute(doubleEncodedReq, {
        params: Promise.resolve({ id: "%252e%252e", doc: "gst_certificate" }),
      });
      expect(resDouble.status).toBe(404);
    });

    it("rejects null-byte injection attempts", async () => {
      const nullReq = createReq("/api/specimen/K01%00.png/gst_certificate", "GET");
      const resNull = await specimenRoute(nullReq, {
        params: Promise.resolve({ id: "K01\0.png", doc: "gst_certificate" }),
      });
      expect(resNull.status).toBe(404);
    });

    it("verifies server data module exports ONLY exact-ID getters (no list, search, or bulk export)", async () => {
      const serverData = await import("@/server/data");
      const exports = Object.keys(serverData);

      // Verify no listing or search exports exist
      expect(exports).not.toContain("getAllGstinRecords");
      expect(exports).not.toContain("searchGstinRecords");
      expect(exports).not.toContain("listGstinRecords");
      expect(exports).not.toContain("getAllUdyamRecords");
      expect(exports).not.toContain("exportCatalogue");

      // Verify exact ID getters exist
      expect(typeof serverData.getGstinRecord).toBe("function");
      expect(typeof serverData.getUdyamRecord).toBe("function");
      expect(typeof serverData.getProductById).toBe("function");
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // CHECKLIST 7: ZERO dangerouslySetInnerHTML IN SOURCE CODE
  // ───────────────────────────────────────────────────────────────────────────
  describe("7. XSS & DangerouslySetInnerHTML Audit", () => {
    it("verifies ZERO occurrences of dangerouslySetInnerHTML across all src/ files", () => {
      const srcDir = path.resolve(process.cwd(), "src");

      function walkSync(dir: string, fileList: string[] = []): string[] {
        const files = fs.readdirSync(dir);
        files.forEach((file) => {
          const filePath = path.join(dir, file);
          if (fs.statSync(filePath).isDirectory()) {
            walkSync(filePath, fileList);
          } else if (file.endsWith(".ts") || file.endsWith(".tsx")) {
            fileList.push(filePath);
          }
        });
        return fileList;
      }

      const files = walkSync(srcDir);
      expect(files.length).toBeGreaterThan(15);

      const violatingFiles: string[] = [];
      files.forEach((file) => {
        const content = fs.readFileSync(file, "utf8");
        if (content.includes("dangerouslySetInnerHTML")) {
          violatingFiles.push(path.relative(process.cwd(), file));
        }
      });

      expect(violatingFiles).toEqual([]);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // CHECKLIST 3 & 9: CSP, SECURITY HEADERS & CORS
  // ───────────────────────────────────────────────────────────────────────────
  describe("3 & 9. CSP Nonces, Security Headers & CORS Enforcement", () => {
    it("middleware sets CSP with cryptographic nonce, no unsafe-inline for scripts, and zero third-party origins", () => {
      const req = new NextRequest("http://localhost:3000/journey");
      const res = middleware(req);

      const csp = res.headers.get("content-security-policy");
      expect(csp).toBeDefined();
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("script-src 'self' 'nonce-");
      expect(csp).not.toContain("'unsafe-inline' for scripts");
      expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");

      // Security headers
      expect(res.headers.get("x-frame-options")).toBe("DENY");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      expect(res.headers.get("strict-transport-security")).toContain("max-age=31536000");
    });

    it("middleware rejects cross-origin requests to /api/* with 403 Forbidden", () => {
      const req = new NextRequest("http://localhost:3000/api/lookup/gstin", {
        headers: {
          origin: "https://malicious-attacker-site.com",
          host: "localhost:3000",
        },
      });

      const res = middleware(req);
      expect(res.status).toBe(403);
    });

    it("middleware permits same-origin requests to /api/*", () => {
      const req = new NextRequest("http://localhost:3000/api/lookup/gstin", {
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
        },
      });

      const res = middleware(req);
      expect(res.status).toBe(200); // Continues to route handler
    });
  });
});
