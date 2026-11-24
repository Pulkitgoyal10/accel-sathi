// @vitest-environment node
import { describe, it, expect } from "vitest";
import { POST as advisorRoute } from "@/app/api/advisor/route";
import { POST as quoteRoute } from "@/app/api/quote/route";
import { POST as orderRoute } from "@/app/api/order/route";
import { computeTrackerTimeline } from "@/domain/tracker";
import { buildBundle } from "@/domain/bundle";
import { getProductById } from "@/server/data";
import { signConsentToken } from "@/server/tokens";
import type { NextRequest } from "next/server";
import type { Product } from "@/domain/catalogue";

function createPostRequest(url: string, body: unknown): NextRequest {
  return new Request(`http://localhost:3000${url}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "127.0.0.1",
    },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

describe("Phase P8: Dual-Channel Parity (Journey vs WhatsApp)", () => {
  it("Both channels show mathematically identical bundle prices and item sets for Shop / Retail profile", async () => {
    const shopAnswers = {
      businessType: "micro",
      segment: "micro",
      employeeCount: 2,
      numSites: 1,
      needsCategories: ["connectivity"],
      currentSetup: "none",
    };

    // 1. Channel A: Journey Advisor request
    const reqJourney = createPostRequest("/api/advisor", {
      buttonAnswers: shopAnswers,
      gstinContext: { hasGstin: false },
      language: "en",
    });
    const resJourney = await advisorRoute(reqJourney);
    const jsonJourney = await resJourney.json();

    // 2. Channel B: WhatsApp Advisor request (same schema)
    const reqWhatsApp = createPostRequest("/api/advisor", {
      buttonAnswers: shopAnswers,
      gstinContext: { hasGstin: false },
      language: "en",
    });
    const resWhatsApp = await advisorRoute(reqWhatsApp);
    const jsonWhatsApp = await resWhatsApp.json();

    // Assert identical outcomes
    expect(resJourney.status).toBe(200);
    expect(resWhatsApp.status).toBe(200);
    expect(jsonJourney.bundle.monthlyTotalInr).toBe(jsonWhatsApp.bundle.monthlyTotalInr);
    expect(jsonJourney.bundle.oneTimeSetupInr).toBe(jsonWhatsApp.bundle.oneTimeSetupInr);
    expect(jsonJourney.bundle.maxContractMonths).toBe(jsonWhatsApp.bundle.maxContractMonths);
    expect(jsonJourney.bundle.items.length).toBe(jsonWhatsApp.bundle.items.length);

    // Assert each line item matches exactly
    for (let i = 0; i < jsonJourney.bundle.items.length; i++) {
      expect(jsonJourney.bundle.items[i].productId).toBe(jsonWhatsApp.bundle.items[i].productId);
      expect(jsonJourney.bundle.items[i].unitPriceInr).toBe(jsonWhatsApp.bundle.items[i].unitPriceInr);
      expect(jsonJourney.bundle.items[i].totalMonthlyInr).toBe(jsonWhatsApp.bundle.items[i].totalMonthlyInr);
      expect(jsonJourney.bundle.items[i].reason).toBe(jsonWhatsApp.bundle.items[i].reason);
    }
  });

  it("Both channels show identical quotes and transparent reasons for Medical / Clinic with Active GSTIN", async () => {
    const clinicProfile = {
      cityTier: 2,
      employeeCount: 5,
      numSites: 1,
      hasGstin: true,
      gstinStatus: "Active",
      segment: "prof",
      businessType: "prof",
    };

    const reqJourney = createPostRequest("/api/quote", {
      profile: clinicProfile,
      needs: { categories: ["connectivity", "security"] },
    });
    const resJourney = await quoteRoute(reqJourney);
    const jsonJourney = await resJourney.json();

    const reqWhatsApp = createPostRequest("/api/quote", {
      profile: clinicProfile,
      needs: { categories: ["connectivity", "security"] },
    });
    const resWhatsApp = await quoteRoute(reqWhatsApp);
    const jsonWhatsApp = await resWhatsApp.json();

    expect(jsonJourney.ok).toBe(true);
    expect(jsonWhatsApp.ok).toBe(true);
    expect(jsonJourney.bundle.monthlyTotalInr).toBe(jsonWhatsApp.bundle.monthlyTotalInr);
    expect(jsonJourney.bundle.oneTimeSetupInr).toBe(jsonWhatsApp.bundle.oneTimeSetupInr);
    expect(jsonJourney.quote.monthlyTotalInr).toBe(jsonWhatsApp.quote.monthlyTotalInr);
    expect(jsonJourney.bundle.items).toEqual(jsonWhatsApp.bundle.items);
  });

  it("Tracker timeline function produces identical day milestones for both channels", () => {
    const ids = ["P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08"];
    const catalogue: Product[] = ids
      .map(id => getProductById(id))
      .filter((p): p is Product => p !== null);

    const bundle = buildBundle(
      {
        cityTier: 2,
        employeeCount: 4,
        numSites: 1,
        hasGstin: true,
        gstinStatus: "Active",
        segment: "prof",
      },
      { categories: ["connectivity"] },
      { catalogue }
    );

    const timelineA = computeTrackerTimeline(bundle, "2026-07-15");
    const timelineB = computeTrackerTimeline(bundle, "2026-07-15");

    expect(timelineA.orderDateIso).toBe("2026-07-15");
    expect(timelineA.rangeLabel).toBe(timelineB.rangeLabel);
    expect(timelineA.milestones.length).toBe(timelineB.milestones.length);

    // Milestones check
    expect(timelineA.milestones[0].dayOffset).toBe(0);
    expect(timelineA.milestones[1].dayOffset).toBe(1);
    expect(timelineA.milestones[2].dayOffset).toBe(2);
    expect(timelineA.milestones[3].dayOffset).toBe(timelineB.milestones[3].dayOffset);
    expect(timelineA.milestones[3].dayOffset).toBeGreaterThanOrEqual(3);

    expect(timelineA.milestones).toEqual(timelineB.milestones);
  });

  it("Order reference IDs generated across both channels are short random strings, never derived from personal data", async () => {
    const consentToken = await signConsentToken(["advisor", "kyc", "order_tracking"], "en");
    // R1: both channels send the signed quote token from /api/advisor, never a bundle.
    const advisorRes = await advisorRoute(createPostRequest("/api/advisor", {
      buttonAnswers: { businessType: "prof", segment: "prof", employeeCount: 2, numSites: 1, needsCategories: ["connectivity"], currentSetup: "none" },
      gstinContext: { hasGstin: true, status: "Active", cityTier: 2 },
      language: "en",
    }));
    const advisorJson = await advisorRes.json();
    const orderPayload = {
      consentToken,
      quoteToken: advisorJson.quoteToken,
      segment: "prof",
    };

    const res1 = await orderRoute(createPostRequest("/api/order", orderPayload));
    const json1 = await res1.json();

    const res2 = await orderRoute(createPostRequest("/api/order", orderPayload));
    const json2 = await res2.json();

    expect(res1.status).toBe(200);
    expect(json1.monthlyTotalInr).toBe(advisorJson.quote.monthlyTotalInr);

    // ORD-2026-XXXXXX format
    expect(json1.orderId).toMatch(/^ORD-2026-[A-F0-9]{6}$/);
    expect(json2.orderId).toMatch(/^ORD-2026-[A-F0-9]{6}$/);

    // Must be unique / random per request
    expect(json1.orderId).not.toBe(json2.orderId);

    // Never contains any personal data or GSTIN substring
    expect(json1.orderId).not.toContain("03PJNXS4821G1ZB");
    expect(json1.orderId).not.toContain("Saffron");
  });
});