import { describe, it, expect } from "vitest";
import { speechLang, sanitizeVoiceTranscript } from "@/domain/voice";

describe("Voice Input & Speech Recognition (Phase C)", () => {
  describe("Language mapping (speechLang)", () => {
    it("maps 'en' to 'en-IN'", () => {
      expect(speechLang("en")).toBe("en-IN");
    });

    it("maps 'hi' to 'hi-IN'", () => {
      expect(speechLang("hi")).toBe("hi-IN");
    });

    it("maps 'pa' to 'pa-IN'", () => {
      expect(speechLang("pa")).toBe("pa-IN");
    });

    it("falls back to 'en-IN' for unrecognized languages", () => {
      expect(speechLang("fr")).toBe("en-IN");
      expect(speechLang("")).toBe("en-IN");
    });
  });

  describe("Transcript sanitization (sanitizeVoiceTranscript)", () => {
    it("handles empty or null string gracefully", () => {
      expect(sanitizeVoiceTranscript("")).toBe("");
    });

    it("preserves legitimate business requirements text", () => {
      const input = "We need high speed fibre internet for 5 staff members";
      expect(sanitizeVoiceTranscript(input)).toBe(input);
    });

    it("scrubs phone numbers from voice transcripts", () => {
      const input = "Call me at 9876543210 for installation";
      const scrubbed = sanitizeVoiceTranscript(input);
      expect(scrubbed).not.toContain("9876543210");
      expect(scrubbed).toContain("[removed]");
    });

    it("scrubs email addresses from voice transcripts", () => {
      const input = "My email is owner@kirana-store.com please send quote";
      const scrubbed = sanitizeVoiceTranscript(input);
      expect(scrubbed).not.toContain("owner@kirana-store.com");
      expect(scrubbed).toContain("[removed]");
    });

    it("scrubs GSTIN from voice transcripts", () => {
      const input = "Our GST number is 03PJNXS4821G1ZB please check";
      const scrubbed = sanitizeVoiceTranscript(input);
      expect(scrubbed).not.toContain("03PJNXS4821G1ZB");
      expect(scrubbed).toContain("[removed]");
    });

    it("truncates transcripts exceeding 500 characters", () => {
      const longInput = "a".repeat(600);
      const scrubbed = sanitizeVoiceTranscript(longInput);
      expect(scrubbed.length).toBeLessThanOrEqual(500);
    });
  });
});
