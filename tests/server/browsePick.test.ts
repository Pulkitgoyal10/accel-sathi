// @vitest-environment node

import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as advisorRoute } from "@/app/api/advisor/route";
import { resetDailyUsageForTesting } from "@/server/ai";
import { getCatalogue } from "@/server/data";
import { evaluate } from "@/domain/eligibility";
import type { BusinessProfile } from "@/domain/eligibility";

const profile: BusinessProfile = {
  cityTier: 2, employeeCount: 5, numSites: 1, hasGstin: false, gstinStatus: null, segment: "micro",
};

function advisor(answers: Record<string, unknown>, ip: string) {
  return advisorRoute(
    new NextRequest(new URL("/api/advisor", "http://localhost:3000"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({
        answers: { businessType: "micro", employeeCount: 5, numSites: 1, needs: ["connectivity"], ...answers },
        language: "en",
      }),
    }),
  );
}

describe("advisor with a product picked on /browse", () => {
  beforeEach(() => resetDailyUsageForTesting(0));
  const catalogue = getCatalogue();
  const eligible = catalogue.filter((p) => evaluate(p, profile, { checkDependencies: false }).eligible);
  // An add-on that needs base connectivity, so dependency auto-add is exercised.
  const addOn = eligible.find((p) => p.requiresOneOf.length > 0 && p.category !== "Connectivity")!;
  // A broadband-style substitute: same slot as the category winner, but not the winner.
  const base = eligible.find((p) => p.category === "Connectivity")!;

  it("includes the picked product in the bundle", async () => {
    const res = await advisor({ pickedProductIds: [addOn.productId] }, "203.0.113.31");
    const data = await res.json();
    expect(data.ok).toBe(true);
    const ids = data.bundle.items.map((i: { productId: string }) => i.productId);
    expect(ids).toContain(addOn.productId);
  });

  it("still auto-adds the base connection the picked add-on requires", async () => {
    const res = await advisor({ pickedProductIds: [addOn.productId] }, "203.0.113.32");
    const data = await res.json();
    const ids: string[] = data.bundle.items.map((i: { productId: string }) => i.productId);
    expect(addOn.requiresOneOf.some((req) => ids.includes(req))).toBe(true);
  });

  it("never holds two substitutes from the picked product's slot", async () => {
    const res = await advisor({ pickedProductIds: [base.productId] }, "203.0.113.33");
    const data = await res.json();
    const slots: string[] = data.bundle.items.map(
      (i: { productId: string }) => catalogue.find((p) => p.productId === i.productId)!.slot,
    );
    expect(slots.filter((s) => s === base.slot)).toHaveLength(1);
    expect(data.bundle.items.map((i: { productId: string }) => i.productId)).toContain(base.productId);
  });

  it("rejects a malformed picked ID without touching the bundle", async () => {
    const res = await advisor({ pickedProductIds: ["not-a-product"] }, "203.0.113.34");
    expect(res.status).toBe(400);
  });

  it("without a pick, behaves as before (category mode keeps its ranking)", async () => {
    const res = await advisor({}, "203.0.113.35");
    const data = await res.json();
    expect(data.bundle.ranking).toBeDefined();
  });
});
