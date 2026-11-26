/**
 * Which nudge to show, if any (blueprint §6). Pure TypeScript: no I/O, no clock, no AI.
 * The rules are data (Mongo nudge_rules); the caller says what just happened, what is true now,
 * which consents are in force and which rules are cooling down. Same input, same answer.
 */

/** The in-app moments. Earlier in the list wins when several happen at once. */
export const NUDGE_MOMENTS = ["checkout_started", "kyc_started", "quote_engaged", "return_visit", "quote_shown"] as const;
export type NudgeMoment = (typeof NUDGE_MOMENTS)[number];

export interface NudgeRule {
  id: string;
  trigger: { event: string; state?: Record<string, unknown> };
  channel: "in_app" | "push" | "email" | "whatsapp";
  /** Seconds before this rule may show to the same visitor again. */
  cooldown: number;
  requiresConsent: boolean;
}

export interface NudgeState {
  signedIn: boolean;
  orderPlaced: boolean;
  /** Add-on changes made on the price step. */
  addonChanges: number;
  secondsOnQuote: number;
  hasSavedQuote: boolean;
}

export interface NudgeInput {
  rules: readonly NudgeRule[];
  /** What just happened. Unknown names are ignored. */
  events: readonly string[];
  state: NudgeState;
  /** Consent purposes in force for this visitor. */
  consents: readonly string[];
  /** IDs of rules still inside their cooldown. */
  coolingDown: readonly string[];
}

const atLeast = (value: number, min: unknown): boolean => typeof min === "number" && value >= min;

/** Every condition must hold, except the two engagement thresholds, where either one is enough. Unknown keys fail closed. */
function conditionsHold(conditions: Record<string, unknown>, state: NudgeState): boolean {
  const thresholds: boolean[] = [];
  for (const [key, want] of Object.entries(conditions)) {
    if (key === "required") continue; // not a condition: see isRequired
    else if (key === "signedIn") {
      if (state.signedIn !== want) return false;
    } else if (key === "hasSavedQuote") {
      if (state.hasSavedQuote !== want) return false;
    } else if (key === "minAddonChanges") thresholds.push(atLeast(state.addonChanges, want));
    else if (key === "minSecondsOnQuote") thresholds.push(atLeast(state.secondsOnQuote, want));
    else return false;
  }
  return thresholds.length === 0 || thresholds.some(Boolean);
}

/** A required prompt (sign-in at checkout) is a gate, not a reminder: no cooldown can switch it off. */
export function isRequired(rule: NudgeRule): boolean {
  return rule.trigger.state?.required === true;
}

/** The consent a rule needs: showing something in the app uses saved progress; sending it out needs notifications. */
export function consentNeeded(rule: NudgeRule): string | null {
  if (!rule.requiresConsent) return null;
  return rule.channel === "in_app" ? "save_progress" : "notifications";
}

/** The ID of the one nudge to show now, or null. */
export function evaluateNudge(input: NudgeInput): string | null {
  const { rules, events, state, consents, coolingDown } = input;
  for (const moment of NUDGE_MOMENTS) {
    if (!events.includes(moment)) continue;
    for (const rule of rules) {
      if (rule.trigger.event !== moment || rule.channel !== "in_app") continue;
      if (!isRequired(rule) && (state.orderPlaced || coolingDown.includes(rule.id))) continue;
      const purpose = consentNeeded(rule);
      if (purpose && !consents.includes(purpose)) continue;
      if (conditionsHold(rule.trigger.state ?? {}, state)) return rule.id;
    }
  }
  return null;
}
