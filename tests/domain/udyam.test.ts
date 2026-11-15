import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isValidUdyam, maskUdyam, nearMatchUdyam } from "@/domain/udyam";

describe("domain/udyam", () => {
  const registryPath = path.resolve(__dirname, "../../src/server/data/udyam_registry.json");
  const registryData: Array<{ udyamNumber: string; enterpriseName: string; city: string }> = JSON.parse(
    fs.readFileSync(registryPath, "utf8")
  );

  it("format regex matches all 2,723 Udyam numbers in registry", () => {
    expect(registryData.length).toBe(2723);

    let passedCount = 0;
    for (const r of registryData) {
      if (isValidUdyam(r.udyamNumber)) {
        passedCount++;
      }
    }
    expect(passedCount).toBe(2723);
  });

  it("rejects malformed Udyam numbers", () => {
    expect(isValidUdyam("UDYAM-KL-00-123")).toBe(false);
    expect(isValidUdyam("UDYAM-12-00-3078801")).toBe(false);
    expect(isValidUdyam("")).toBe(false);
    expect(isValidUdyam("UDYAM-KL-00-3078801A")).toBe(false);
  });

  it("maskUdyam preserves state and last 3/4 digits while masking middle digits", () => {
    const masked = maskUdyam("UDYAM-KL-00-3078801");
    expect(masked).toBe("UDYAM-KL-••-••••801");
    expect(masked.startsWith("UDYAM-KL-")).toBe(true);
    expect(masked.endsWith("801")).toBe(true);

    // Fallback masking branch
    const fallbackMasked = maskUdyam("UDYAM-CUSTOM-12345");
    expect(fallbackMasked).toContain("••-••••");

    // Very short string returns as is
    expect(maskUdyam("SHORT")).toBe("SHORT");
  });

  it("nearMatchUdyam finds 1-character typos", () => {
    const registryMap = new Map<string, { enterpriseName: string; city: string }>();
    for (const r of registryData) {
      registryMap.set(r.udyamNumber, { enterpriseName: r.enterpriseName, city: r.city });
    }
    const mockLookup = (candidate: string) => registryMap.get(candidate) ?? null;

    // Introduce typo in last digit: UDYAM-KL-00-3078802 instead of UDYAM-KL-00-3078801
    const typo = "UDYAM-KL-00-3078802";
    const candidates = nearMatchUdyam(typo, mockLookup);
    expect(candidates.length).toBeGreaterThan(0);
    const found = candidates.find(c => c.udyamMasked === maskUdyam("UDYAM-KL-00-3078801"));
    expect(found).toBeDefined();
    expect(found?.enterpriseName).toBe("Balaji Dental Care LLP");
  });
});
