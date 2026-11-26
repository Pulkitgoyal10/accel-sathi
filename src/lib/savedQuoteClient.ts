/** Reopening a saved quote, and handing it to the journey in this tab. */
import type { AddonCandidate, BundleResult } from "@/domain/bundle";
import type { QuoteResult } from "@/domain/quote";
import { JOURNEY_STATE_KEY } from "@/lib/browsePick";
import { clearJourneyStorage, hasStoredOrder } from "@/lib/journeyStorage";

export interface OpenedQuote {
  profile: { cityTier: number; employeeCount: number; numSites: number; hasGstin: boolean; gstinStatus: string | null; segment?: string };
  bundle: BundleResult;
  quote: QuoteResult;
  quoteToken: string;
  addons: AddonCandidate[];
  traceId?: string;
}

export type OpenResult =
  /** Genuine, and today's rules give the same items and price. */
  | { status: "verified"; opened: OpenedQuote }
  /** Refused for any reason: changed prices, an expired quote or a record that no longer matches its seal. */
  | { status: "changed" }
  | { status: "error" };

export async function openSavedQuote(id: string): Promise<OpenResult> {
  try {
    const res = await fetch("/api/account/quotes/open", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!res.ok) return { status: "error" };
    const body = (await res.json()) as Partial<OpenedQuote> & { ok?: boolean; genuine?: boolean; matches?: boolean };
    if (!body.ok) return { status: "error" };
    // Prices are used only when both answers are yes.
    if (body.genuine !== true || body.matches !== true) return { status: "changed" };
    if (!body.bundle || !body.quote || !body.quoteToken || !body.profile) return { status: "error" };
    return { status: "verified", opened: body as OpenedQuote };
  } catch {
    return { status: "error" };
  }
}

/** Puts a verified quote on the price step of this tab's journey. An earlier order in this tab is cleared first. */
export function putQuoteInJourney(o: OpenedQuote): void {
  if (hasStoredOrder()) clearJourneyStorage();
  const segment = o.profile.segment;
  sessionStorage.setItem(
    JOURNEY_STATE_KEY,
    JSON.stringify({
      gstinData: { hasGstin: o.profile.hasGstin },
      advisorAnswers: {
        businessType: segment,
        segment,
        employeeCount: o.profile.employeeCount,
        numSites: o.profile.numSites,
        needsCategories: ["connectivity"],
        currentSetup: "none",
      },
      advisorResult: {
        profile: o.profile,
        bundle: o.bundle,
        quote: o.quote,
        quoteToken: o.quoteToken,
        addons: o.addons,
        traceId: o.traceId,
        explanation: "",
        source: "template",
      },
    })
  );
}
