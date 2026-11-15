/**
 * src/domain/flow.ts
 * Channel-agnostic finite state machine for Accel Sathi journey & WhatsApp conversations.
 * Zero I/O, zero external framework dependencies.
 */

export type FlowStep =
  | "welcome"
  | "language"
  | "gstin"
  | "business_type"
  | "sites_staff"
  | "needs"
  | "current_setup"
  | "summary"
  | "quote"
  | "kyc"
  | "tracker"
  | "handoff";

export interface FlowData {
  language: "en" | "hi" | "pa";
  gstin?: string;
  hasGstin: boolean;
  gstinStatus?: string | null;
  tradeName?: string;
  segment?: string;
  city?: string;
  cityTier: number;
  numSites: number;
  employeeCount: number;
  needsCategories: string[];
  selectedProductIds: string[];
  recipeName?: string;
  currentProvider?: string;
  monthlyTelecomSpendInr?: number;
  quoteAccepted: boolean;
  kycCompleted: boolean;
  kycToken?: string;
  orderId?: string;
  handoffReason?: string;
}

export interface FlowState {
  step: FlowStep;
  previousStep?: FlowStep;
  data: FlowData;
  error?: string;
}

export type FlowEvent =
  | { type: "START" }
  | { type: "SET_LANGUAGE"; language: "en" | "hi" | "pa" }
  | { type: "SUBMIT_GSTIN"; gstin: string; tradeName?: string; city?: string; cityTier?: number; status?: string }
  | { type: "SKIP_GSTIN" }
  | { type: "SELECT_BUSINESS_TYPE"; segment: string }
  | { type: "SUBMIT_SITES_STAFF"; numSites: number; employeeCount: number; cityTier?: number; city?: string }
  | { type: "SUBMIT_NEEDS"; categories?: string[]; productIds?: string[]; recipeName?: string }
  | { type: "SUBMIT_CURRENT_SETUP"; currentProvider?: string; monthlyTelecomSpendInr?: number }
  | { type: "CONFIRM_SUMMARY" }
  | { type: "ACCEPT_QUOTE" }
  | { type: "COMPLETE_KYC"; kycToken: string; status?: "Valid" | "Needs confirmation" }
  | { type: "ENTER_HANDOFF"; reason?: string }
  | { type: "RESUME_FROM_HANDOFF" }
  | { type: "RESET" };

export function createInitialState(language: "en" | "hi" | "pa" = "en"): FlowState {
  return {
    step: "welcome",
    data: {
      language,
      hasGstin: false,
      cityTier: 2,
      numSites: 1,
      employeeCount: 1,
      needsCategories: [],
      selectedProductIds: [],
      quoteAccepted: false,
      kycCompleted: false,
    },
  };
}

/**
 * Pure state transition function.
 * Channel-agnostic: drives both web wizard (/journey) and WhatsApp skin (/whatsapp).
 * Handoff can be entered from any state.
 */
export function transition(current: FlowState, event: FlowEvent): FlowState {
  // Global handoff handler: can enter handoff from any state
  if (event.type === "ENTER_HANDOFF") {
    return {
      step: "handoff",
      previousStep: current.step !== "handoff" ? current.step : current.previousStep,
      data: {
        ...current.data,
        handoffReason: event.reason ?? "Customer requested human advisor assistance",
      },
    };
  }

  // Resume from handoff: returns to previous active state
  if (event.type === "RESUME_FROM_HANDOFF") {
    if (current.step === "handoff" && current.previousStep) {
      return {
        step: current.previousStep,
        previousStep: undefined,
        data: current.data,
      };
    }
    return current;
  }

  // Global reset
  if (event.type === "RESET") {
    return createInitialState(current.data.language);
  }

  switch (current.step) {
    case "welcome":
      if (event.type === "START") {
        return { ...current, step: "language" };
      }
      if (event.type === "SET_LANGUAGE") {
        return {
          step: "gstin",
          data: { ...current.data, language: event.language },
        };
      }
      return current;

    case "language":
      if (event.type === "SET_LANGUAGE") {
        return {
          step: "gstin",
          data: { ...current.data, language: event.language },
        };
      }
      return current;

    case "gstin":
      if (event.type === "SUBMIT_GSTIN") {
        return {
          step: "business_type",
          data: {
            ...current.data,
            hasGstin: true,
            gstin: event.gstin,
            tradeName: event.tradeName,
            city: event.city ?? current.data.city,
            cityTier: event.cityTier ?? current.data.cityTier,
            gstinStatus: event.status ?? "Active",
          },
        };
      }
      if (event.type === "SKIP_GSTIN") {
        return {
          step: "business_type",
          data: {
            ...current.data,
            hasGstin: false,
            gstin: undefined,
            gstinStatus: null,
          },
        };
      }
      return current;

    case "business_type":
      if (event.type === "SELECT_BUSINESS_TYPE") {
        return {
          step: "sites_staff",
          data: { ...current.data, segment: event.segment },
        };
      }
      return current;

    case "sites_staff":
      if (event.type === "SUBMIT_SITES_STAFF") {
        return {
          step: "needs",
          data: {
            ...current.data,
            numSites: event.numSites,
            employeeCount: event.employeeCount,
            cityTier: event.cityTier ?? current.data.cityTier,
            city: event.city ?? current.data.city,
          },
        };
      }
      return current;

    case "needs":
      if (event.type === "SUBMIT_NEEDS") {
        return {
          step: "current_setup",
          data: {
            ...current.data,
            needsCategories: event.categories ?? current.data.needsCategories,
            selectedProductIds: event.productIds ?? current.data.selectedProductIds,
            recipeName: event.recipeName ?? current.data.recipeName,
          },
        };
      }
      return current;

    case "current_setup":
      if (event.type === "SUBMIT_CURRENT_SETUP") {
        return {
          step: "summary",
          data: {
            ...current.data,
            currentProvider: event.currentProvider,
            monthlyTelecomSpendInr: event.monthlyTelecomSpendInr,
          },
        };
      }
      return current;

    case "summary":
      if (event.type === "CONFIRM_SUMMARY") {
        return { ...current, step: "quote" };
      }
      return current;

    case "quote":
      if (event.type === "ACCEPT_QUOTE") {
        return {
          step: "kyc",
          data: { ...current.data, quoteAccepted: true },
        };
      }
      return current;

    case "kyc":
      if (event.type === "COMPLETE_KYC") {
        return {
          step: "tracker",
          data: {
            ...current.data,
            kycCompleted: true,
            kycToken: event.kycToken,
            orderId: `ORD-${Date.now().toString(36).toUpperCase()}`,
          },
        };
      }
      return current;

    case "tracker":
      // Terminal tracking state
      return current;

    case "handoff":
      // Handled at top level
      return current;

    default:
      return current;
  }
}
