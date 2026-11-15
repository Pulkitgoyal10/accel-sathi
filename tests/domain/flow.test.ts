import { describe, it, expect } from "vitest";
import { createInitialState, transition, type FlowState } from "@/domain/flow";

describe("domain/flow (Conversation Finite State Machine)", () => {
  it("initializes at welcome step with default values", () => {
    const state = createInitialState("hi");
    expect(state.step).toBe("welcome");
    expect(state.data.language).toBe("hi");
    expect(state.data.hasGstin).toBe(false);
  });

  it("walks through complete happy path sequence to tracker", () => {
    let s: FlowState = createInitialState("en");

    // 1. welcome -> language
    s = transition(s, { type: "START" });
    expect(s.step).toBe("language");

    // 2. language -> gstin
    s = transition(s, { type: "SET_LANGUAGE", language: "hi" });
    expect(s.step).toBe("gstin");
    expect(s.data.language).toBe("hi");

    // 3. gstin -> business_type (submit active GSTIN)
    s = transition(s, {
      type: "SUBMIT_GSTIN",
      gstin: "32TTNXB7384T1ZW",
      tradeName: "Balaji Dental Care LLP",
      city: "Kochi",
      cityTier: 2,
      status: "Active",
    });
    expect(s.step).toBe("business_type");
    expect(s.data.hasGstin).toBe(true);
    expect(s.data.tradeName).toBe("Balaji Dental Care LLP");

    // 4. business_type -> sites_staff
    s = transition(s, { type: "SELECT_BUSINESS_TYPE", segment: "prof" });
    expect(s.step).toBe("sites_staff");
    expect(s.data.segment).toBe("prof");

    // 5. sites_staff -> needs
    s = transition(s, { type: "SUBMIT_SITES_STAFF", numSites: 1, employeeCount: 6 });
    expect(s.step).toBe("needs");
    expect(s.data.employeeCount).toBe(6);

    // 6. needs -> current_setup
    s = transition(s, {
      type: "SUBMIT_NEEDS",
      categories: ["Connectivity", "Security"],
      productIds: ["P02", "P20"],
    });
    expect(s.step).toBe("current_setup");
    expect(s.data.selectedProductIds).toEqual(["P02", "P20"]);

    // 7. current_setup -> summary
    s = transition(s, {
      type: "SUBMIT_CURRENT_SETUP",
      currentProvider: "Competitor B",
      monthlyTelecomSpendInr: 3000,
    });
    expect(s.step).toBe("summary");
    expect(s.data.monthlyTelecomSpendInr).toBe(3000);

    // 8. summary -> quote
    s = transition(s, { type: "CONFIRM_SUMMARY" });
    expect(s.step).toBe("quote");

    // 9. quote -> kyc
    s = transition(s, { type: "ACCEPT_QUOTE" });
    expect(s.step).toBe("kyc");
    expect(s.data.quoteAccepted).toBe(true);

    // 10. kyc -> tracker
    s = transition(s, { type: "COMPLETE_KYC", kycToken: "tok_test_123" });
    expect(s.step).toBe("tracker");
    expect(s.data.kycCompleted).toBe(true);
    expect(s.data.orderId).toBeDefined();
  });

  it("supports skipping GSTIN without blocking the journey", () => {
    let s = createInitialState("en");
    s = transition(s, { type: "START" });
    s = transition(s, { type: "SET_LANGUAGE", language: "en" });
    expect(s.step).toBe("gstin");

    s = transition(s, { type: "SKIP_GSTIN" });
    expect(s.step).toBe("business_type");
    expect(s.data.hasGstin).toBe(false);
    expect(s.data.gstin).toBeUndefined();
  });

  it("can enter handoff from ANY state and resume cleanly", () => {
    const statesToTest = [
      "welcome",
      "language",
      "gstin",
      "business_type",
      "sites_staff",
      "needs",
      "current_setup",
      "summary",
      "quote",
      "kyc",
    ] as const;

    for (const step of statesToTest) {
      const state: FlowState = {
        step,
        data: {
          language: "en",
          hasGstin: false,
          cityTier: 2,
          numSites: 1,
          employeeCount: 2,
          needsCategories: [],
          selectedProductIds: [],
          quoteAccepted: false,
          kycCompleted: false,
        },
      };

      const inHandoff = transition(state, {
        type: "ENTER_HANDOFF",
        reason: "Need help with product choices",
      });
      expect(inHandoff.step).toBe("handoff");
      expect(inHandoff.previousStep).toBe(step);
      expect(inHandoff.data.handoffReason).toBe("Need help with product choices");

      // Resuming returns back to the original step
      const resumed = transition(inHandoff, { type: "RESUME_FROM_HANDOFF" });
      expect(resumed.step).toBe(step);
    }
  });

  it("handles RESET and unexpected events gracefully", () => {
    let s = createInitialState("en");
    s = transition(s, { type: "START" });
    s = transition(s, { type: "SET_LANGUAGE", language: "pa" });
    expect(s.step).toBe("gstin");

    // Unexpected event in gstin step returns state unchanged
    const unhandled = transition(s, { type: "START" });
    expect(unhandled.step).toBe("gstin");

    // Resuming when not in handoff returns state unchanged
    const notInHandoff = transition(s, { type: "RESUME_FROM_HANDOFF" });
    expect(notInHandoff.step).toBe("gstin");

    // Reset event resets to welcome
    const reset = transition(s, { type: "RESET" });
    expect(reset.step).toBe("welcome");
    expect(reset.data.language).toBe("pa");
  });
});
