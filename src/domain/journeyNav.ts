/**
 * Journey navigation rules (E1). Pure TypeScript: no I/O, no framework, no storage.
 * Decides which step a visitor may see, given what they have already completed.
 * flows.ts (WhatsApp/MCP) is a separate story and is deliberately not touched.
 */

export type JourneyStep = 1 | 2 | 3 | 4 | 5;

export const JOURNEY_STEP_COUNT = 5;

/** What the visitor has finished so far. Booleans only: no personal data enters this module. */
export interface JourneyNavState {
  /** S1 done: GSTIN confirmed or "I don't have a GSTIN" chosen. */
  gstinDone: boolean;
  /** S2 produced an advisor result (bundle + quote). */
  hasAdvisorResult: boolean;
  /** S3 accepted: a quote selection exists. */
  hasQuoteSelection: boolean;
  /** S4 produced a KYC summary and consent. */
  hasKycSummary: boolean;
  /** An order ID exists (S5 placed the order). */
  hasOrder: boolean;
}

export const EMPTY_NAV_STATE: JourneyNavState = {
  gstinDone: false,
  hasAdvisorResult: false,
  hasQuoteSelection: false,
  hasKycSummary: false,
  hasOrder: false,
};

/** Parses a `?step=` value. Anything that is not a whole number 1-5 gives undefined. */
export function parseStep(raw: string | null | undefined): JourneyStep | undefined {
  if (raw == null || !/^[1-5]$/.test(raw)) return undefined;
  return Number(raw) as JourneyStep;
}

/** The furthest step this state may open. Each step needs every earlier one. */
export function furthestAllowedStep(state: JourneyNavState): JourneyStep {
  if (!state.gstinDone) return 1;
  if (!state.hasAdvisorResult) return 2;
  if (!state.hasQuoteSelection) return 3;
  if (!state.hasKycSummary) return 4;
  return 5;
}

/**
 * The step to show for a requested one. A request beyond what is allowed (a deep link, a stale
 * history entry) falls back to the furthest allowed step. No request resumes at the furthest step.
 */
export function resolveStep(requested: number | undefined, state: JourneyNavState): JourneyStep {
  const furthest = furthestAllowedStep(state);
  if (requested === undefined || !Number.isInteger(requested) || requested < 1) return furthest;
  if (requested > furthest) return furthest;
  return requested as JourneyStep;
}

/** Once an order exists, steps 1-4 open read-only and the visitor can only start a new order. */
export function isOrderLocked(state: JourneyNavState): boolean {
  return state.hasOrder;
}

/** True when the step is finished and may be re-opened from the stepper. */
export function isStepReachableBack(step: number, current: number, state: JourneyNavState): boolean {
  return Number.isInteger(step) && step >= 1 && step < current && step <= furthestAllowedStep(state);
}

/** The step the back control goes to: S1 leaves the journey (null), S2-S5 go one step back. */
export function previousStep(step: JourneyStep): JourneyStep | null {
  return step === 1 ? null : ((step - 1) as JourneyStep);
}
