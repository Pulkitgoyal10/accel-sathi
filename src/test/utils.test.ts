// Placeholder test — real domain tests come in P3
import { describe, it, expect } from "vitest";
import { cn, formatINR } from "@/lib/utils";

describe("utils", () => {
  it("cn merges class names", () => {
    expect(cn("a", "b")).toBe("a b");
    expect(cn("a", false && "b")).toBe("a");
  });

  it("formatINR formats Indian rupees", () => {
    const result = formatINR(1000);
    expect(result).toContain("1,000");
    expect(result).toContain("₹");
  });
});
