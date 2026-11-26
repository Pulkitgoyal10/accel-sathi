import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ApiDocsPage from "@/app/docs/api/page";
import { buildApiDocs } from "@/server/apiDocs";
import * as schemas from "@/server/schemas";

const GSTIN_ANYWHERE = /[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]/;
// Any standalone 10-digit run (phone-shaped). Longer runs such as the integer bounds
// Zod emits for .int() (9007199254740991) are schema constants, not identifiers.
const PHONE_10 = /(?<![0-9])[0-9]{10}(?![0-9])/;
const PAN_ANYWHERE = /[A-Z]{5}[0-9]{4}[A-Z]/;

describe("/docs/api", () => {
  const html = renderToStaticMarkup(<ApiDocsPage />);

  it("lists every documented route and method", () => {
    for (const d of buildApiDocs()) {
      expect(html).toContain(d.path);
    }
    expect(buildApiDocs().length).toBeGreaterThanOrEqual(12);
  });

  it("renders JSON Schema generated from the Zod schemas", () => {
    const quote = buildApiDocs().find((d) => d.path === "/api/quote")!;
    expect(quote.schema).toMatchObject({ type: "object" });
    // R3: price options left the request schema, so a request-only field is checked instead.
    expect(JSON.stringify(quote.schema)).toContain("productIds");
    expect(JSON.stringify(quote.schema)).not.toContain("priceMode");
    expect(JSON.stringify(quote.schema)).not.toContain("yearlyDiscountPercent");
    expect(html).toContain("employeeCount");
  });

  it("contains no GSTIN, 10-digit phone or PAN", () => {
    expect(html).not.toMatch(GSTIN_ANYWHERE);
    expect(html).not.toMatch(PHONE_10);
    expect(html).not.toMatch(PAN_ANYWHERE);
  });

  it("every example validates against the schema it documents", () => {
    const byPath: Record<string, { parse: (v: unknown) => unknown }> = {
      "/api/advisor": schemas.AdvisorRequestSchema,
      "/api/quote": schemas.QuoteRequestSchema,
      "/api/lookup/udyam": schemas.UdyamLookupSchema,
      "/api/kyc/evaluate": schemas.KycEvaluateSchema,
      "/api/consent": schemas.ConsentSchema,
      "/api/order": schemas.OrderRequestSchema,
      "/api/tracker": schemas.TrackerQuerySchema,
      "/api/handoff": schemas.HandoffSchema,
      "/api/lookup/gstin": schemas.GstinLookupSchema,
      "/api/verify": schemas.VerifyRequestSchema,
      "/api/search-index": schemas.SearchIndexQuerySchema,
    };
    for (const d of buildApiDocs()) {
      if (!d.schema) continue;
      expect(() => byPath[d.path].parse(d.example), d.path).not.toThrow();
    }
  });

  it("route files export only HTTP handlers and config", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        return statSync(p).isDirectory() ? walk(p) : n === "route.ts" ? [p] : [];
      });
    for (const f of walk("src/app/api")) {
      const src = readFileSync(f, "utf8");
      const exports = [...src.matchAll(/^export\s+(?:async\s+)?(?:function|const)\s+(\w+)/gm)].map((m) => m[1]);
      for (const e of exports) {
        expect(["GET", "POST", "PUT", "PATCH", "DELETE", "dynamic", "runtime", "revalidate", "maxDuration"], `${f}: ${e}`).toContain(e);
      }
    }
  });
});
