// @vitest-environment node

import { describe, it, expect } from "vitest";
import { scrubPii, containsPii, normalizeIndicDigits, MAX_SCRUBBED_INPUT_LENGTH } from "@/server/scrubber";

describe("PII Scrubber (src/server/scrubber.ts)", () => {
  it("normalizes Devanagari and Gurmukhi digits to ASCII 0-9", () => {
    expect(normalizeIndicDigits("०१२३४५६७८९")).toBe("0123456789");
    expect(normalizeIndicDigits("੦੧੨੩੪੫੬੭੮੯")).toBe("0123456789");
    expect(normalizeIndicDigits("दुकान १२३")).toBe("दुकान 123");
  });

  const trickyCases: Array<{ name: string; input: string; expectedToContain?: string; shouldRedact: boolean }> = [
    {
      name: "1. Standard Indian 10-digit mobile without spaces",
      input: "Call me on 9876543210 for details",
      shouldRedact: true,
    },
    {
      name: "2. Mobile with +91 country code",
      input: "My WhatsApp is +919876543210 please ping",
      shouldRedact: true,
    },
    {
      name: "3. Mobile with +91 and spaces",
      input: "Reach out at +91 98765 43210 anytime",
      shouldRedact: true,
    },
    {
      name: "4. Mobile with +91 and hyphens",
      input: "Mobile: +91-98765-43210",
      shouldRedact: true,
    },
    {
      name: "5. Mobile with 0 prefix",
      input: "Number: 09876543210",
      shouldRedact: true,
    },
    {
      name: "6. Mobile with 3-3-4 hyphens",
      input: "Phone: 987-654-3210",
      shouldRedact: true,
    },
    {
      name: "7. Mobile with 5-5 split space",
      input: "Call 98765 43210 today",
      shouldRedact: true,
    },
    {
      name: "8. Landline with STD code and hyphen",
      input: "Office desk: 011-23456789",
      shouldRedact: true,
    },
    {
      name: "9. Landline with STD code and space",
      input: "Direct line 022 23456789",
      shouldRedact: true,
    },
    {
      name: "10. Standard email address",
      input: "Send invoice to pulkit.goyal@example.com immediately",
      shouldRedact: true,
    },
    {
      name: "11. Email with plus addressing and subdomain",
      input: "Contact info+kirana@store.airtel.co.in",
      shouldRedact: true,
    },
    {
      name: "12. Standard 10-character PAN card",
      input: "Owner PAN is ABCDE1234F verified",
      shouldRedact: true,
    },
    {
      name: "13. PAN card with hyphens",
      input: "PAN: ABCDE-1234-F",
      shouldRedact: true,
    },
    {
      name: "14. Standard 15-character GSTIN",
      input: "Company GSTIN 03PJNXS4821G1ZB active",
      shouldRedact: true,
    },
    {
      name: "15. GSTIN with hyphens and spaces",
      input: "GST: 03-PJNXS-4821-G1ZB",
      shouldRedact: true,
    },
    {
      name: "16. Standard Udyam registration",
      input: "Certificate UDYAM-PB-12-0001234 submitted",
      shouldRedact: true,
    },
    {
      name: "17. Udyam with spaces",
      input: "UDYAM PB 12 0001234",
      shouldRedact: true,
    },
    {
      name: "18. Aadhaar-like 12-digit number with spaces (4-4-4)",
      input: "Aadhaar: 1234 5678 9012",
      shouldRedact: true,
    },
    {
      name: "19. Aadhaar-like 12-digit number with hyphens",
      input: "UID 1234-5678-9012",
      shouldRedact: true,
    },
    {
      name: "20. Aadhaar-like 12-digit number continuous",
      input: "Identity 123456789012 confirmed",
      shouldRedact: true,
    },
    {
      name: "21. Devanagari 10-digit mobile number",
      input: "मेरा फोन ९८७६५४३२१० है",
      shouldRedact: true,
    },
    {
      name: "22. Devanagari phone with space",
      input: "नंबर ९८७६५ ४३२१० पर कॉल करें",
      shouldRedact: true,
    },
    {
      name: "23. Devanagari Aadhaar number",
      input: "आधार संख्या १२३४ ५६७८ ९०१२",
      shouldRedact: true,
    },
    {
      name: "24. Devanagari digits in Udyam",
      input: "उद्यम UDYAM-PB-१२-०००१२३४",
      shouldRedact: true,
    },
    {
      name: "25. Devanagari digits in GSTIN",
      input: "जीएसटी ०३PJNXS४८२१G१ZB",
      shouldRedact: true,
    },
    {
      name: "26. Gurmukhi 10-digit phone number",
      input: "ਮੇਰਾ ਫੋਨ ਨੰਬਰ ੯੮੭੬੫੪੩੨੧੦ ਹੈ",
      shouldRedact: true,
    },
    {
      name: "27. Gurmukhi Aadhaar number",
      input: "ਆਧਾਰ ੧੨੩੪ ੫੬੭੮ ੯੦੧੨ ਦਰਜ ਕੀਤਾ ਗਿਆ",
      shouldRedact: true,
    },
    {
      name: "28. 9+ digit continuous run",
      input: "Ref code 987654321 is logged",
      shouldRedact: true,
    },
    {
      name: "29. 16-digit card or account number with spaces",
      input: "Account 5412 7512 3412 3456",
      shouldRedact: true,
    },
  ];

  for (const tc of trickyCases) {
    it(`redacts tricky string: ${tc.name}`, () => {
      expect(containsPii(tc.input)).toBe(true);
      const scrubbed = scrubPii(tc.input);
      expect(scrubbed).toContain("[removed]");
      // Ensure raw secret was wiped
      if (tc.name.includes("mobile") || tc.name.includes("Phone")) {
        expect(scrubbed).not.toMatch(/98765/);
      }
    });
  }

  describe("Preserves non-PII business quantities", () => {
    it("preserves employee count, site count, and budget numbers", () => {
      const input = "We have 5 employees and 2 branch shops with monthly spend 1500 rupees";
      expect(containsPii(input)).toBe(false);
      expect(scrubPii(input)).toBe(input);
    });

    it("preserves 6-digit Indian pin codes", () => {
      const input = "Our store is located in Ludhiana at pincode 141001";
      expect(containsPii(input)).toBe(false);
      expect(scrubPii(input)).toBe(input);
    });

    it("preserves Hindi business requirements text", () => {
      const input = "हमारी किराना दुकान में ३ कर्मचारी हैं और हमें तेज इंटरनेट चाहिए";
      expect(containsPii(input)).toBe(false);
      expect(scrubPii(input)).toBe(input);
    });
  });

  describe("Boundary and length caps", () => {
    it("returns empty string for null, undefined, or empty input", () => {
      expect(scrubPii(null)).toBe("");
      expect(scrubPii(undefined)).toBe("");
      expect(scrubPii("")).toBe("");
    });

    it("strictly truncates scrubbed input to MAX_SCRUBBED_INPUT_LENGTH (500 chars)", () => {
      const longInput = "a".repeat(700);
      const scrubbed = scrubPii(longInput);
      expect(scrubbed.length).toBe(MAX_SCRUBBED_INPUT_LENGTH);
      expect(scrubbed.length).toBeLessThanOrEqual(500);
    });

    it("collapses consecutive [removed] tags cleanly", () => {
      const input = "9876543210 test@email.com 03PJNXS4821G1ZB";
      const scrubbed = scrubPii(input);
      expect(scrubbed).toBe("[removed]");
    });
  });
});
