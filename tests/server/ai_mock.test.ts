// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";

// Set up mock generateContent
const mockGenerateContent = vi.fn();

vi.mock("@google/genai", () => {
  return {
    GoogleGenAI: class MockGoogleGenAI {
      models = {
        generateContent: mockGenerateContent,
      };
    },
  };
});

import {
  extractProfile,
  explainRecommendation,
  classifyAiError,
  resetDailyUsageForTesting,
} from "@/server/ai";

describe("Gemini Integration with Mocked @google/genai", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "mock-valid-gemini-key-1234567890";
    process.env.AI_DAILY_CAP = "300";
    resetDailyUsageForTesting(0);
  });

  it("extractProfile returns source='ai' when Gemini returns valid JSON", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        businessType: "micro",
        employees: 3,
        sites: 1,
        needs: ["connectivity"],
        currentSetup: "airtel",
        languageDetected: "hi",
      }),
    });

    const res = await extractProfile("हमारी दुकान में 3 कर्मचारी हैं", "hi");
    expect(res.source).toBe("ai");
    expect(res.profile.businessType).toBe("micro");
    expect(res.profile.employees).toBe(3);
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  });

  it("extractProfile falls back to source='template' when Gemini returns invalid JSON", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: "NOT_VALID_JSON { hello: world",
    });

    const res = await extractProfile("retail shop with 4 employees", "en");
    expect(res.source).toBe("template");
    expect(res.templateReason).toBe("Invalid JSON from AI");
    expect(res.profile.businessType).toBe("micro");
    expect(res.profile.employees).toBe(4);
  });

  it("extractProfile falls back to source='template' when key is unset", async () => {
    delete process.env.GEMINI_API_KEY;

    const res = await extractProfile("retail shop with 4 employees", "en");
    expect(res.source).toBe("template");
    expect(res.templateReason).toBe("GEMINI_API_KEY not configured");
  });

  it("explainRecommendation returns source='ai' when Gemini returns text", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: "आपकी दुकान के लिए यह पारदर्शी प्लान ₹1,500 प्रति माह में उपलब्ध है। इसमें हाई स्पीड ब्रॉडबैंड और वाई-फाई शामिल है। कोई अतिरिक्त शुल्क नहीं है।",
    });

    const mockSummary = {
      businessType: "micro",
      employees: 3,
      sites: 1,
      bundleItems: [
        { productName: "Airtel Business Broadband 200M", quantity: 1, monthlyInr: 1500, reason: "Fast internet" },
      ],
      monthlyTotalInr: 1500,
      setupFeeInr: 0,
      contractMonths: 12,
      ruleReasons: ["Tier 1 coverage"],
    };

    const res = await explainRecommendation(mockSummary, "hi");
    expect(res.source).toBe("ai");
    expect(res.text).toContain("₹1,500");
  });

  it("retries with gemini-3.5-flash-lite if primary model returns 404 or 429", async () => {
    // First call rejects with 404 MODEL_NOT_FOUND
    mockGenerateContent.mockRejectedValueOnce(new Error("404 Not Found: model gemini-3.8-flash"));
    // Second call (fallback) resolves
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        businessType: "micro",
        employees: 2,
        sites: 1,
        needs: ["connectivity"],
        currentSetup: null,
        languageDetected: "en",
      }),
    });

    const res = await extractProfile("shop with 2 workers", "en");
    expect(res.source).toBe("ai");
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    // Verify fallback model was called
    expect(mockGenerateContent.mock.calls[1][0].model).toBe("gemini-3.5-flash-lite");
  });

  it("classifyAiError maps error messages to standard short codes", () => {
    expect(classifyAiError("403 API_KEY_INVALID")).toBe("AUTH_FAILED");
    expect(classifyAiError("404 model not found")).toBe("MODEL_NOT_FOUND");
    expect(classifyAiError("429 resource exhausted quota exceeded")).toBe("QUOTA_EXCEEDED");
    expect(classifyAiError("request timed out after 8000ms")).toBe("TIMEOUT");
    expect(classifyAiError("Unexpected token in JSON")).toBe("INVALID_JSON");
    expect(classifyAiError("fetch failed ECONNRESET")).toBe("NETWORK_ERROR");
    expect(classifyAiError("something random")).toBe("UNKNOWN_ERROR");
  });
});
