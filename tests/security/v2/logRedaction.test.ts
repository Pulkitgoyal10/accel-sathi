// @vitest-environment node
/** V12 F1: a failed database query must not put its parameters (tokens, addresses) into the logs. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { logSafe } from "@/server/logSafe";

afterEach(() => vi.restoreAllMocks());

const logged = (run: () => void) => {
  const lines: unknown[][] = [];
  for (const level of ["log", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation((...a) => void lines.push(a));
  run();
  return JSON.stringify(lines);
};

describe("V12: logSafe redaction", () => {
  it("drops the parameters of a failed query, keeping the statement", () => {
    const error = new DrizzleQueryError(
      'insert into "sessions" ("token","user_id") values ($1,$2)',
      ["sEsSiOnToKeN-abc123XYZ", "user_42", "v1:ciphertext-of-an-email"],
      new Error("connection reset")
    );
    const out = logged(() => logSafe.error("Auth request failed", error));
    expect(out).toContain("Failed query");
    expect(out).not.toContain("sEsSiOnToKeN-abc123XYZ");
    expect(out).not.toContain("ciphertext-of-an-email");
    expect(out).not.toContain("user_42");
  });

  it("redacts email addresses and spaced or +91 phone numbers in messages and metadata", () => {
    const out = logged(() => {
      logSafe.error("failed for ramesh.kumar+test@example.co.in", new Error("duplicate key (a@b.com)"));
      logSafe.warn("could not reach +91 98765 43210", { note: "write to owner@shop.in" });
    });
    for (const raw of ["ramesh.kumar", "a@b.com", "98765 43210", "owner@shop.in"]) expect(out).not.toContain(raw);
  });
});
