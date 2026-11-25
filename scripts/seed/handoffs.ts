import type * as s from "../../src/server/db/schema";
import { count, DAY_MS, VOLUMES, type SeedConfig } from "./config";
import type { SeedProfile } from "./profiles";
import { allocate, fakerFor, pad } from "./rng";

type Handoff = typeof s.handoffs.$inferInsert;

/** AI-style briefs, written from templates. No names, phones, emails or identifiers. */
const BRIEFS: Record<string, string[]> = {
  COMPLEX_MULTI_SITE: [
    "Customer runs several outlets and wants one bill with different plans per site. Needs a person to confirm site-by-site feasibility.",
    "Multi-site retail business asking for failover on some branches only. Rules allow it; customer wants a walkthrough of the receipt.",
    "Business with branches in two cities asked how installation is sequenced across sites.",
  ],
  KYC_MISMATCH: [
    "Name on the uploaded document differs from the registry trade name. Customer says the shop was renamed.",
    "Address proof looks older than 90 days. Customer is asking what else is accepted.",
    "Document was hard to read. Customer wants help re-uploading a clearer copy.",
  ],
  VOICE_HELP: [
    "Customer prefers to speak, not type. Needs help moving through the journey in Hindi.",
    "Customer used the voice assistant and was not sure the answer matched the question. Asked for a call back.",
    "Customer is more comfortable in Punjabi and asked for human help with the form.",
  ],
  PRICING_QUESTION: [
    "Customer asked why the monthly total includes a setup fee spread. Wants the receipt explained line by line.",
    "Customer compared the yearly plan with monthly billing and wants the saving confirmed.",
    "Customer asked whether GST is included in the shown price.",
  ],
};
const REASONS = Object.keys(BRIEFS);

/** 150 handoffs: four reasons in equal shares, 70% open. */
export function buildHandoffs(cfg: SeedConfig, profiles: SeedProfile[]): Handoff[] {
  const f = fakerFor(cfg.seed, "handoffs");
  const n = count(cfg, VOLUMES.handoffs);
  const reasons = allocate(f, n, REASONS.map((r) => [r, 1] as const));
  const status = allocate(f, n, [["OPEN", 70], ["CLOSED", 30]] as const);
  const users = profiles.filter((p) => p.registered && !p.persona);
  return reasons.map((reasonCode, i) => ({
    id: `hof_${pad(i)}`,
    userId: f.helpers.arrayElement(users).userId,
    reasonCode,
    brief: f.helpers.arrayElement(BRIEFS[reasonCode]),
    status: status[i],
    createdAt: new Date(cfg.today.getTime() - f.number.int({ min: 0, max: 29 }) * DAY_MS + f.number.int({ min: 4, max: 15 }) * 3_600_000),
    source: "seed",
  }));
}
