import type * as s from "../../src/server/db/schema";
import { maskGstin } from "../../src/domain/gstin";
import { auditHash, GENESIS_HASH } from "../../src/server/audit";
import { count, DAY_MS, VOLUMES, type SeedConfig } from "./config";
import type { SeedProfile } from "./profiles";
import { allocate, fakerFor, pad, pin } from "./rng";
import { tradeName } from "./words";

type KycCase = typeof s.kycCases.$inferInsert;
type Audit = typeof s.auditLog.$inferInsert;
type Status = (typeof s.KYC_STATUSES)[number];

/** Rule codes from src/domain/kyc.ts. */
export const REVIEW_REASONS = [
  ["name_mismatch", ["KYC_NAME_MATCH"], "Name on the document does not match the registry trade name."],
  ["address_old", ["KYC_ADDRESS_FRESH"], "Address proof is older than 90 days."],
  ["blurred", ["KYC_DOC_PRESENT"], "Document image was too blurred to read reliably."],
] as const;
const FAIL_REASONS = [
  [["KYC_GSTIN_REGISTRY"], "GSTIN is cancelled or suspended in the registry."],
  [["KYC_UDYAM_FORMAT_REGISTRY"], "Udyam number is not valid or not in the registry."],
  [["KYC_ID_VALID"], "Signatory ID failed the format check."],
] as const;

export interface ExtractionDoc {
  caseId: string;
  docType: string;
  fields: Record<string, string>;
  confidence: Record<string, number>;
  model: string;
  createdAt: Date;
  source: "seed";
}
export interface KycOut {
  cases: KycCase[];
  extractions: ExtractionDoc[];
  audit: Audit[];
  statuses: Map<string, Status>;
}

/** 400 KYC cases (PASSED 70 / NEEDS_REVIEW 18 / FAILED 12), one Mongo extraction each, plus the audit chain. */
export function buildKyc(cfg: SeedConfig, profiles: SeedProfile[]): KycOut {
  const f = fakerFor(cfg.seed, "kyc");
  const n = count(cfg, VOLUMES.kyc);
  const gurpreet = profiles.find((p) => p.persona === "gurpreet")!;
  const pool = f.helpers.shuffle(profiles.filter((p) => p.registered && !p.persona));
  const owners = [gurpreet, ...pool].slice(0, n);

  const statuses = allocate<Status>(f, owners.length, [["PASSED", 70], ["NEEDS_REVIEW", 18], ["FAILED", 12]]);
  pin(statuses, 0, "NEEDS_REVIEW", new Set()); // Gurpreet's case needs review

  const nReview = statuses.filter((x) => x === "NEEDS_REVIEW").length;
  const reviewKinds = allocate(f, nReview, REVIEW_REASONS.map((r, i) => [i, 1] as const));
  const nFail = statuses.filter((x) => x === "FAILED").length;
  const failKinds = allocate(f, nFail, FAIL_REASONS.map((_, i) => [i, 1] as const));
  let ri = 0;
  let fi = 0;
  const cases: KycCase[] = [];
  const extractions: ExtractionDoc[] = [];
  const stat = new Map<string, Status>();
  const audit: Omit<Audit, "prevHash" | "hash">[] = [];
  const times = new Map<string, Date>();

  owners.forEach((p, i) => {
    const status = statuses[i];
    const id = `kyc_${pad(i)}`;
    const ageDays = f.number.int({ min: 0, max: 24 });
    const createdAt = new Date(cfg.today.getTime() - ageDays * DAY_MS + f.number.int({ min: 4, max: 14 }) * 3_600_000);
    let ruleCodes: string[] = [];
    let reviewKind: string | null = null;
    let note: string | null = null;
    if (status === "NEEDS_REVIEW") {
      const r = REVIEW_REASONS[reviewKinds[ri++]];
      ruleCodes = [...r[1]];
      reviewKind = r[0];
    } else if (status === "FAILED") {
      const r = FAIL_REASONS[failKinds[fi++]];
      ruleCodes = [...r[0]];
      note = `Rejected. ${r[1]}`;
    }
    cases.push({ id, userId: p.userId, status, ruleCodes, extractionRef: id, reviewerNote: note, createdAt, source: "seed" });
    stat.set(id, status);
    times.set(id, createdAt);

    const blurred = reviewKind === "blurred";
    const conf = (lo: number, hi: number) => Math.round(f.number.float({ min: lo, max: hi }) * 100) / 100;
    extractions.push({
      caseId: id,
      docType: p.hasGstin ? "gst_certificate" : "udyam_certificate",
      fields: {
        tradeName: tradeName(f, p.segment),
        city: p.city,
        state: p.state,
        ...(p.gstin ? { gstin: maskGstin(p.gstin) } : {}),
        address: `•••••, ${p.city}, ${p.state}`,
      },
      confidence: {
        tradeName: conf(blurred ? 0.3 : 0.85, blurred ? 0.55 : 0.99),
        address: conf(blurred ? 0.3 : 0.8, blurred ? 0.55 : 0.98),
        ...(p.gstin ? { gstin: conf(0.9, 0.99) } : {}),
      },
      model: "seed-ocr (simulated)",
      // Anchored on the real clock so the 30-day TTL does not delete the demo documents at once.
      createdAt: new Date(cfg.docAnchor.getTime() - ageDays * DAY_MS),
      source: "seed",
    });
    audit.push({ id: "", at: new Date(createdAt.getTime() + 60_000), actor: "system", action: "kyc.evaluate", target: id, source: "seed" });
    if (status === "FAILED")
      audit.push({ id: "", at: new Date(createdAt.getTime() + 2 * 3_600_000), actor: "reviewer:arjun", action: "kyc.reject", target: id, source: "seed" });
  });

  // Reviewer overrides on a few passed cases, to reach the target audit volume.
  const target = count(cfg, VOLUMES.audit);
  const passed = f.helpers.shuffle(cases.filter((c) => c.status === "PASSED"));
  for (const c of passed) {
    if (audit.length >= target) break;
    audit.push({ id: "", at: new Date((times.get(c.id as string) as Date).getTime() + 3 * 3_600_000), actor: "reviewer:arjun", action: "kyc.approve", target: c.id as string, source: "seed" });
  }

  audit.sort((a, b) => (a.at as Date).getTime() - (b.at as Date).getTime() || String(a.target).localeCompare(String(b.target)) || String(a.action).localeCompare(String(b.action)));
  let prev = GENESIS_HASH;
  const chained: Audit[] = audit.map((a, i) => {
    const hash = auditHash(prev, { at: a.at as Date, actor: a.actor, action: a.action, target: (a.target as string) ?? null });
    const row = { ...a, id: `aud_${pad(i)}`, prevHash: prev, hash } as Audit;
    prev = hash;
    return row;
  });
  return { cases, extractions, audit: chained, statuses: stat };
}
