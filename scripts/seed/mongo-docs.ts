import type { SeedConfig } from "./config";
import { buildProductContent } from "./product-content";
import type { ExtractionDoc } from "./kyc";
import { buildNudges } from "./nudges";
import { buildOffers } from "./offers";
import { buildTemplates } from "./templates";
import { SEED } from "./config";

/** All MongoDB documents (every one carries source: 'seed'). */
export function buildContent(cfg: SeedConfig, extractions: ExtractionDoc[]) {
  return {
    productContent: buildProductContent(cfg),
    docExtractions: extractions,
    offers: buildOffers(cfg),
    nudgeRules: buildNudges(),
    notificationTemplates: buildTemplates(),
    // One config for the /impact "Simulated live" stream (seeded generator, 2 s ticks). No ticks stored.
    simRuns: [{ seed: SEED, startedAt: cfg.today, ticks: [], source: "seed" as const }],
  };
}
