import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  isValidGstin,
  calculateGstinChecksum,
  maskGstin,
  nearMatchCandidates,
  charToValue,
  valueToChar,
} from "@/domain/gstin";

describe("domain/gstin", () => {
  const registryPath = path.resolve(__dirname, "../../src/server/data/gstin_registry.json");
  const registryData: Array<{ gstin: string; tradeName: string; city: string }> = JSON.parse(
    fs.readFileSync(registryPath, "utf8")
  );

  it("character value mapping behaves correctly", () => {
    expect(charToValue("0")).toBe(0);
    expect(charToValue("9")).toBe(9);
    expect(charToValue("A")).toBe(10);
    expect(charToValue("Z")).toBe(35);
    expect(charToValue("a")).toBe(10); // case insensitive
    expect(charToValue("?")).toBe(-1);

    expect(valueToChar(0)).toBe("0");
    expect(valueToChar(9)).toBe("9");
    expect(valueToChar(10)).toBe("A");
    expect(valueToChar(35)).toBe("Z");
    expect(valueToChar(36)).toBe("");
  });

  it("checksum algorithm passes for all 3,534 registry GSTINs", () => {
    expect(registryData.length).toBe(3534);

    let passedCount = 0;
    for (const record of registryData) {
      const gstin = record.gstin;
      const computedCheck = calculateGstinChecksum(gstin);
      if (computedCheck === gstin[14] && isValidGstin(gstin)) {
        passedCount++;
      }
    }

    expect(passedCount).toBe(3534);
  });

  it("rejects invalid GSTIN formats and bad checksums", () => {
    // Bad length
    expect(isValidGstin("32TTNXB7384T1Z")).toBe(false);
    expect(isValidGstin("32TTNXB7384T1ZWW")).toBe(false);
    expect(isValidGstin("")).toBe(false);

    // Corrupted checksum char
    expect(isValidGstin("32TTNXB7384T1ZA")).toBe(false);

    // Invalid non-alphanumeric chars
    expect(isValidGstin("32TTNXB7384T1Z#")).toBe(false);
  });

  it("maskGstin correctly masks GSTIN as first 2 + 9 bullets + last 4", () => {
    const masked = maskGstin("32TTNXB7384T1ZW");
    expect(masked).toBe("32•••••••••T1ZW");
    expect(masked.length).toBe(15);
    expect(masked.startsWith("32")).toBe(true);
    expect(masked.endsWith("T1ZW")).toBe(true);
  });

  it("nearMatchCandidates suggests candidate ONLY if 1-char typo has valid checksum and exists in registry", () => {
    const registryMap = new Map<string, { tradeName: string; city: string }>();
    for (const r of registryData) {
      registryMap.set(r.gstin, { tradeName: r.tradeName, city: r.city });
    }
    const mockLookup = (candidate: string) => registryMap.get(candidate) ?? null;

    // Pick a real GSTIN: "32TTNXB7384T1ZW" (Balaji Dental Care LLP)
    // If we introduce a 1-character typo in the body without altering the check char:
    // e.g. "32TTNXB7384T1YW" -> checksum will usually NOT match, so no false suggestion
    const typoWithInvalidChecksum = "32TTNXB7384T1YW";
    const candidates1 = nearMatchCandidates(typoWithInvalidChecksum, mockLookup);
    // Should NOT contain random invalid items; if it matches the original it must be valid
    for (const c of candidates1) {
      expect(c.gstinMasked).toBeDefined();
      expect(c.tradeName).toBeDefined();
    }

    // Now test a typo where the last character (checksum) is mistyped
    // e.g. user typed "32TTNXB7384T1ZA" instead of "32TTNXB7384T1ZW"
    const typoCheckChar = "32TTNXB7384T1ZA";
    const candidates2 = nearMatchCandidates(typoCheckChar, mockLookup);

    expect(candidates2.length).toBeGreaterThan(0);
    const foundOriginal = candidates2.find(c => c.gstinMasked === maskGstin("32TTNXB7384T1ZW"));
    expect(foundOriginal).toBeDefined();
    expect(foundOriginal?.tradeName).toBe("Balaji Dental Care LLP");
    expect(foundOriginal?.city).toBe("Kochi");
  });
});
