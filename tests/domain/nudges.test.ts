/** V3b: which nudge shows at each moment, using the very rules the seed writes to Mongo. */
import { describe, it, expect } from "vitest";
import { evaluateNudge, type NudgeInput, type NudgeRule, type NudgeState } from "../../src/domain/nudges";
import { buildNudges } from "../../scripts/seed/nudges";

const rules = buildNudges() as NudgeRule[];
const guest: NudgeState = { signedIn: false, orderPlaced: false, addonChanges: 0, secondsOnQuote: 0, hasSavedQuote: false };
const account: NudgeState = { ...guest, signedIn: true, hasSavedQuote: true };

const ask = (events: string[], state: Partial<NudgeState> = {}, over: Partial<NudgeInput> = {}) =>
  evaluateNudge({ rules, events, state: { ...guest, ...state }, consents: [], coolingDown: [], ...over });

describe("the five moments", () => {
  it("1. a quote is shown: offer to save it, to guests only", () => {
    expect(ask(["quote_shown"])).toBe("save_after_quote");
    expect(ask(["quote_shown"], { signedIn: true })).toBeNull();
  });

  it("2. a custom bundle: 2 add-on changes, or 3 minutes on the price step", () => {
    expect(ask(["quote_engaged"], { addonChanges: 1 })).toBeNull();
    expect(ask(["quote_engaged"], { addonChanges: 2 })).toBe("save_custom_bundle");
    expect(ask(["quote_engaged"], { secondsOnQuote: 179 })).toBeNull();
    expect(ask(["quote_engaged"], { secondsOnQuote: 180 })).toBe("save_custom_bundle");
    expect(ask(["quote_engaged"], { addonChanges: 5, signedIn: true })).toBeNull();
  });

  it("3. KYC starts: offer to save progress", () => {
    expect(ask(["kyc_started"])).toBe("save_kyc_progress");
    expect(ask(["kyc_started"], { signedIn: true })).toBeNull();
  });

  it("4. checkout: a guest must sign in", () => {
    expect(ask(["checkout_started"])).toBe("checkout_sign_in");
    expect(ask(["checkout_started"], { signedIn: true })).toBeNull();
  });

  it("5. returning with a saved quote: only for an account that consented", () => {
    const back = (consents: string[], state: NudgeState = account) => evaluateNudge({ rules, events: ["return_visit"], state, consents, coolingDown: [] });
    expect(back(["save_progress"])).toBe("return_quote_waiting");
    expect(back([])).toBeNull();
    expect(back(["marketing", "analytics"])).toBeNull();
    expect(back(["save_progress"], { ...account, hasSavedQuote: false })).toBeNull();
    expect(back(["save_progress"], { ...account, signedIn: false })).toBeNull();
  });
});

describe("cooldown and priority", () => {
  const all = rules.map((r) => r.id);

  it("a rule that is cooling down stays quiet; another moment can still speak", () => {
    expect(ask(["quote_shown"], {}, { coolingDown: ["save_after_quote"] })).toBeNull();
    expect(ask(["kyc_started"], {}, { coolingDown: ["save_after_quote"] })).toBe("save_kyc_progress");
    expect(ask(["quote_shown"], {}, { coolingDown: all })).toBeNull();
  });

  it("the checkout gate ignores cooldown: it is not a reminder", () => {
    expect(ask(["checkout_started"], {}, { coolingDown: all })).toBe("checkout_sign_in");
  });

  it("after an order, nothing is offered", () => {
    for (const e of ["quote_shown", "quote_engaged", "kyc_started"]) expect(ask([e], { orderPlaced: true, addonChanges: 3 })).toBeNull();
  });

  it("when moments coincide, the later one in the journey wins", () => {
    expect(ask(["quote_shown", "quote_engaged"], { addonChanges: 2 })).toBe("save_custom_bundle");
    expect(ask(["quote_shown", "checkout_started"])).toBe("checkout_sign_in");
  });

  it("only in-app rules for known moments are ever returned", () => {
    for (const e of ["quote_expiring", "payment_failed", "kyc_needs_review", "order_confirmed", "cart_idle", "made_up"]) {
      expect(ask([e], { signedIn: false }, { consents: ["save_progress", "notifications"] })).toBeNull();
    }
    expect(ask([])).toBeNull();
  });

  it("a rule with a condition it does not understand never shows", () => {
    const odd: NudgeRule[] = [{ id: "odd", trigger: { event: "quote_shown", state: { minMoonPhase: 1 } }, channel: "in_app", cooldown: 60, requiresConsent: false }];
    expect(ask(["quote_shown"], {}, { rules: odd })).toBeNull();
  });

  it("same input, same answer", () => {
    expect(ask(["quote_shown"])).toBe(ask(["quote_shown"]));
  });
});
