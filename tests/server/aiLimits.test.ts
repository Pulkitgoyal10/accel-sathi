// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const generate = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: generate };
  },
}));

import {
  explainRecommendation,
  explanationCacheKey,
  extractProfile,
  classifyAiError,
  resetDailyUsageForTesting,
  type StructuredSummaryForExplanation,
} from "@/server/ai";
import { admitAiCall, aiCapKey } from "@/server/aiLimits";
import { _setRedisForTests, type CacheRedis } from "@/server/redis";
import { _resetMemoryRateLimits } from "@/server/ratelimit";

const summary: StructuredSummaryForExplanation = {
  businessType: "micro",
  employees: 3,
  sites: 1,
  bundleItems: [{ productName: "Test Fibre", quantity: 1, monthlyInr: 999, reason: "Internet for the shop" }],
  monthlyTotalInr: 999,
  setupFeeInr: 0,
  contractMonths: 12,
  ruleReasons: [],
};
const GOOD = "This bundle was recommended for your shop. The monthly total is ₹999.";
const apiError = (status: number, message: string) => Object.assign(new Error(message), { status });
const modelsCalled = () => generate.mock.calls.map((c) => c[0].model);

/** Just enough Redis for the cache and the cap. */
function fakeRedis(): CacheRedis & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    get: async (k) => store.get(k) ?? null,
    set: async (k, v, o) => (o?.nx && store.has(k) ? null : (store.set(k, v), "OK")),
    del: async (...keys) => keys.filter((k) => store.delete(k)).length,
    sadd: async () => 1,
    smembers: async () => [],
    expire: async () => 1,
    ping: async () => "PONG",
    incr: async (k) => {
      const n = Number(store.get(k) ?? 0) + 1;
      store.set(k, String(n));
      return n;
    },
  };
}

const env = { key: process.env.GEMINI_API_KEY, cap: process.env.AI_DAILY_CAP, model: process.env.GEMINI_MODEL };

beforeEach(() => {
  generate.mockReset();
  process.env.GEMINI_API_KEY = "mock-valid-gemini-key-1234567890";
  process.env.AI_DAILY_CAP = "300";
  process.env.GEMINI_MODEL = "gemini-primary";
  resetDailyUsageForTesting(0);
  _resetMemoryRateLimits();
  _setRedisForTests(null);
});

afterEach(() => {
  _setRedisForTests(undefined);
  for (const [name, value] of [["GEMINI_API_KEY", env.key], ["AI_DAILY_CAP", env.cap], ["GEMINI_MODEL", env.model]] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe("global daily cap", () => {
  it("cap reached → template, and the model is not called", async () => {
    process.env.AI_DAILY_CAP = "1";
    generate.mockResolvedValue({ text: GOOD });
    expect((await explainRecommendation(summary, "en")).source).toBe("ai");
    const second = await explainRecommendation({ ...summary, employees: 4 }, "en");
    expect(second).toMatchObject({ source: "template", templateReason: "AI daily cap reached" });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("is counted in Redis under ai:cap:<date>, so another instance's calls count too", async () => {
    const redis = fakeRedis();
    _setRedisForTests(redis);
    process.env.AI_DAILY_CAP = "5";
    redis.store.set(aiCapKey(), "5"); // five calls made elsewhere today
    const res = await explainRecommendation(summary, "en");
    expect(res.templateReason).toBe("AI daily cap reached");
    expect(generate).not.toHaveBeenCalled();
    expect(redis.store.get(aiCapKey())).toBe("6");
  });

  it("falls back to an in-memory count when Redis errors", async () => {
    process.env.AI_DAILY_CAP = "1";
    _setRedisForTests({ ...fakeRedis(), incr: async () => { throw new Error("down"); } });
    expect(await admitAiCall()).toBeNull();
    expect(await admitAiCall()).toBe("AI daily cap reached");
  });
});

describe("per-caller per-minute limit", () => {
  it("11th call in a minute falls back for that caller only", async () => {
    for (let i = 0; i < 10; i++) expect(await admitAiCall("user-a")).toBeNull();
    generate.mockResolvedValue({ text: GOOD });
    const limited = await extractProfile("shop with 3 staff", "en", { caller: "user-a" });
    expect(limited).toMatchObject({ source: "template", templateReason: "AI per-minute limit reached" });
    expect(generate).not.toHaveBeenCalled();
    expect(await admitAiCall("user-b")).toBeNull();
  });
});

describe("explanation cache", () => {
  it("cache hit → no second model call, even with the cap used up", async () => {
    process.env.AI_DAILY_CAP = "1";
    generate.mockResolvedValue({ text: GOOD });
    const first = await explainRecommendation(summary, "en");
    const second = await explainRecommendation(summary, "en");
    expect(second).toEqual(first);
    expect(second.source).toBe("ai");
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("works through Redis too, with a 24 h TTL", async () => {
    const redis = fakeRedis();
    const set = vi.spyOn(redis, "set");
    _setRedisForTests(redis);
    generate.mockResolvedValue({ text: GOOD });
    await explainRecommendation(summary, "en");
    await explainRecommendation(summary, "en");
    expect(generate).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith(explanationCacheKey(summary, "en"), expect.any(String), { ex: 86400 });
  });

  it("another quantity, total, staff count or language is another key", () => {
    const base = explanationCacheKey(summary, "en");
    const others = [
      explanationCacheKey(summary, "hi"),
      explanationCacheKey({ ...summary, monthlyTotalInr: 998 }, "en"),
      explanationCacheKey({ ...summary, employees: 9 }, "en"),
      explanationCacheKey({ ...summary, bundleItems: [{ ...summary.bundleItems[0], quantity: 2 }] }, "en"),
    ];
    expect(new Set([base, ...others]).size).toBe(5);
  });

  it("a template fallback is never cached: the next request asks the model again", async () => {
    generate.mockResolvedValueOnce({ text: "It is free. The monthly total is ₹999." });
    generate.mockResolvedValueOnce({ text: GOOD });
    expect((await explainRecommendation(summary, "en")).templateReason).toBe("GUARD_BANNED_FREE");
    expect((await explainRecommendation(summary, "en")).source).toBe("ai");
    expect(generate).toHaveBeenCalledTimes(2);
  });
});

describe("model fallback list", () => {
  it("a bad model id → the fallback model is used", async () => {
    generate.mockRejectedValueOnce(apiError(404, "models/gemini-primary is not found"));
    generate.mockResolvedValueOnce({ text: GOOD });
    expect((await explainRecommendation(summary, "en")).source).toBe("ai");
    expect(modelsCalled()).toEqual(["gemini-primary", "gemini-3.5-flash-lite"]);
  });

  it("walks past two unknown ids", async () => {
    generate.mockRejectedValueOnce(apiError(404, "not found"));
    generate.mockRejectedValueOnce(apiError(404, "not found"));
    generate.mockResolvedValueOnce({ text: GOOD });
    expect((await explainRecommendation(summary, "en")).source).toBe("ai");
    expect(modelsCalled()).toEqual(["gemini-primary", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
  });

  it.each([429, 503])("retries only once on %i, on a lighter model", async (status) => {
    generate.mockRejectedValue(apiError(status, "busy"));
    const res = await explainRecommendation(summary, "en");
    expect(res.source).toBe("template");
    expect(modelsCalled()).toEqual(["gemini-primary", "gemini-3.5-flash-lite"]);
  });

  it("does not retry on a bad key", async () => {
    generate.mockRejectedValue(apiError(403, "denied"));
    expect((await explainRecommendation(summary, "en")).templateReason).toBe("AUTH_FAILED");
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("asks Gemini 3 models not to think at length", async () => {
    process.env.GEMINI_MODEL = "gemini-3.7-flash";
    generate.mockResolvedValue({ text: GOOD });
    await explainRecommendation(summary, "en");
    expect(generate.mock.calls[0][0].config.thinkingConfig).toEqual({ thinkingLevel: "MINIMAL" });
  });

  it("a quota error that mentions 'model' is a quota error, not a missing model", () => {
    const message = "Quota exceeded for metric generate_content, model: gemini-3.7-flash";
    expect(classifyAiError(message, 429)).toBe("QUOTA_EXCEEDED");
    expect(classifyAiError(message)).toBe("QUOTA_EXCEEDED");
    expect(classifyAiError("The model is overloaded", 503)).toBe("UNAVAILABLE");
  });
});
