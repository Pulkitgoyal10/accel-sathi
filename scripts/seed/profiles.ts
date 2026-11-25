import { getCityTier } from "../../src/server/data";
import { maskGstin } from "../../src/domain/gstin";
import { NAMED_RECIPES } from "../../src/domain/bundle";
import registry from "../../src/server/data/gstin_registry.json";
import { count, VOLUMES, type SeedConfig } from "./config";
import { gstinShare, languageShares, segmentShares, type Lang, type SegCode } from "./aggregates";
import { PERSONAS } from "./personas";
import { allocate, fakerFor, pad, pin } from "./rng";

export interface SeedProfile {
  index: number;
  id: string;
  userId: string;
  segment: SegCode;
  city: string;
  state: string;
  cityTier: 1 | 2;
  employees: number;
  sites: number;
  hasGstin: boolean;
  /** Full GSTIN lives only in memory during seeding. Only masked + hash are stored. */
  gstin: string | null;
  gstinStatus: string | null;
  language: Lang;
  registered: boolean;
  persona: (typeof PERSONAS)[number]["key"] | null;
}

interface RegRecord {
  gstin: string;
  city: string;
  state: string;
  status: string;
}
const REG = registry as RegRecord[];

export const maskedGstin = maskGstin;

/** 2,000 business profiles. Segment, GSTIN presence and language use exact quotas from aggregates.json. */
export function buildProfiles(cfg: SeedConfig): SeedProfile[] {
  const f = fakerFor(cfg.seed, "profiles");
  const n = Math.max(count(cfg, VOLUMES.profiles), PERSONAS.length);
  const registered = Math.min(n, Math.max(count(cfg, VOLUMES.registered), PERSONAS.length));

  const segments = allocate(f, n, segmentShares);
  const pinned = new Set<number>();
  PERSONAS.forEach((p, i) => pin(segments, i, p.segment, pinned));

  // GSTIN presence per segment, exact quotas; personas pinned within their segment.
  const hasGstin: boolean[] = new Array(n).fill(false);
  for (const [seg] of segmentShares) {
    const slots = segments.flatMap((s, i) => (s === seg ? [i] : []));
    const flags = allocate(f, slots.length, [[true, gstinShare[seg]], [false, 1 - gstinShare[seg]]] as const);
    const segPinned = new Set<number>();
    slots.forEach((slot, k) => {
      const persona = PERSONAS[slot];
      if (slot < PERSONAS.length && persona) pin(flags, k, persona.hasGstin, segPinned);
    });
    slots.forEach((slot, k) => (hasGstin[slot] = flags[k]));
  }

  const languages = allocate(f, n, languageShares);
  const langPinned = new Set<number>();
  PERSONAS.forEach((p, i) => pin(languages, i, p.language, langPinned));

  // Registry records, in a deterministic shuffled order; personas take a matching Active record.
  const active = REG.filter((r) => r.status === "Active");
  const pool = f.helpers.shuffle([...REG]);
  const used = new Set<string>();
  const take = (pred: (r: RegRecord) => boolean): RegRecord => {
    const r = pool.find((x) => !used.has(x.gstin) && pred(x)) ?? pool.find((x) => !used.has(x.gstin));
    if (!r) throw new Error("GSTIN registry exhausted");
    used.add(r.gstin);
    return r;
  };
  const cities = [...new Set(REG.map((r) => r.city))].sort();
  const cityState = new Map(REG.map((r) => [r.city, r.state]));
  void active;

  const profiles: SeedProfile[] = [];
  for (let i = 0; i < n; i++) {
    const persona = i < PERSONAS.length ? PERSONAS[i] : null;
    const segment = segments[i];
    const recipe = NAMED_RECIPES.find((r) => r.targetSegment === segment)!.recommendedProfile;

    let record: RegRecord | null = null;
    if (hasGstin[i]) {
      record = persona
        ? take((r) => r.status === "Active" && r.city === persona.city)
        : take(() => true);
    }
    const city = record?.city ?? persona?.city ?? f.helpers.arrayElement(cities);
    const state = record?.state ?? cityState.get(city) ?? "India";

    const noise = (base: number) => Math.max(1, Math.round(base * f.number.float({ min: 0.6, max: 1.4 })));
    const employees = persona ? persona.employees : noise(recipe.employeeCount);
    const sites = persona ? persona.sites : segment === "multi" ? Math.max(2, noise(recipe.numSites)) : 1;

    profiles.push({
      index: i,
      id: `bp_${pad(i)}`,
      userId: `usr_${pad(i)}`,
      segment,
      city,
      state,
      cityTier: getCityTier(city) === 1 ? 1 : 2,
      employees,
      sites,
      hasGstin: hasGstin[i],
      gstin: record?.gstin ?? null,
      gstinStatus: record?.status ?? null,
      language: languages[i],
      registered: i < registered,
      persona: persona?.key ?? null,
    });
  }
  return profiles;
}
