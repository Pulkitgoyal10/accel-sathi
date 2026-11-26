import type * as s from "../../src/server/db/schema";
import { createHmac } from "node:crypto";
import { encryptPII as encrypt, hashLookup } from "../../src/server/db/crypto";
import { maskGstin } from "../../src/domain/gstin";
import type { SeedConfig } from "./config";
import { DAY_MS, HISTORY_DAYS } from "./config";
import { PERSONAS } from "./personas";
import type { SeedProfile } from "./profiles";
import { allocate, fakerFor, pad, slug } from "./rng";

type User = typeof s.users.$inferInsert;
type Profile = typeof s.businessProfiles.$inferInsert;
type Consent = typeof s.consents.$inferInsert;

export interface UsersOut {
  users: User[];
  businessProfiles: Profile[];
  consents: Consent[];
  names: Map<string, string>; // userId -> name
}

export const CONSENT_VERSION = "v1";
/** Registered-user consent rates (spec): save_progress 100%, notifications ~60%, analytics ~70%, marketing ~25%. */
const CONSENT_RATES = [
  ["save_progress", 1],
  ["notifications", 0.6],
  ["analytics", 0.7],
  ["marketing", 0.25],
] as const;

/** Deterministic encryption for SEED rows only: the IV is derived from the value, so reseeding gives identical rows. */
const seedIv = (key: Buffer, v: string) => createHmac("sha256", key).update(`seed-iv:${v}`).digest().subarray(0, 12);
const encryptPII = (v: string, key: Buffer) => encrypt(v, key, seedIv(key, v));

/** Synthetic phone, never stored: only the hash and the masked form leave this function. */
function maskedPhone(last4: string): string {
  return `+91 •••••• ${last4}`;
}

export function buildUsers(cfg: SeedConfig, profiles: SeedProfile[]): UsersOut {
  const f = fakerFor(cfg.seed, "users");
  const start = cfg.today.getTime() - HISTORY_DAYS * DAY_MS;
  const users: User[] = [];
  const businessProfiles: Profile[] = [];
  const consents: Consent[] = [];
  const names = new Map<string, string>();
  const usedPhones = new Set<string>();
  const usedEmails = new Set<string>();

  for (const p of profiles) {
    const persona = p.persona ? PERSONAS.find((x) => x.key === p.persona)! : null;
    const name = persona?.name ?? f.person.fullName();
    names.set(p.userId, name);
    const createdAt = new Date(start + f.number.int({ min: 0, max: HISTORY_DAYS * 24 * 60 - 1 }) * 60_000);

    let email: string | null = null;
    let phoneHash: string | null = null;
    let phoneEnc: string | null = null;
    if (p.registered) {
      let e = persona?.email ?? `${slug(name)}@demo.test`;
      for (let k = 2; usedEmails.has(e); k++) e = `${slug(name)}.${k}@demo.test`;
      usedEmails.add(e);
      email = e;
      let phone: string;
      do phone = `9${f.string.numeric(9)}`;
      while (usedPhones.has(phone));
      usedPhones.add(phone);
      phoneHash = hashLookup(`+91${phone}`, cfg.piiKey);
      phoneEnc = encryptPII(maskedPhone(phone.slice(-4)), cfg.piiKey);
    }

    const emailHash = email ? hashLookup(email, cfg.piiKey) : null;
    users.push({
      id: p.userId,
      // Better Auth's address is a stand-in, never the real one (src/server/auth/contact.ts).
      email: `${emailHash ?? `anon-${p.userId}`}@pii.invalid`,
      emailVerified: p.registered,
      emailEnc: email ? encryptPII(email, cfg.piiKey) : null,
      emailHash,
      phoneEnc,
      phoneHash,
      name: p.registered ? name : "Anonymous",
      language: p.language,
      role: persona?.role ?? "user",
      isAnonymous: !p.registered,
      createdAt,
      updatedAt: createdAt,
      source: "seed",
    });

    businessProfiles.push({
      id: p.id,
      userId: p.userId,
      segment: p.segment,
      cityTier: String(p.cityTier),
      employees: p.employees,
      sites: p.sites,
      hasGstin: p.hasGstin,
      gstinStatus: p.gstinStatus,
      gstinMasked: p.gstin ? maskGstin(p.gstin) : null,
      gstinHash: p.gstin ? hashLookup(p.gstin, cfg.piiKey) : null,
      createdAt,
      source: "seed",
    });
  }

  // Consents: exact quotas per purpose over the registered users.
  const registered = profiles.filter((p) => p.registered);
  for (const [purpose, rate] of CONSENT_RATES) {
    const flags = allocate(f, registered.length, [[true, rate], [false, 1 - rate]] as const);
    registered.forEach((p, i) => {
      if (!flags[i]) return;
      const user = users[p.index];
      consents.push({
        id: `con_${purpose}_${pad(p.index)}`,
        userId: p.userId,
        purpose,
        granted: true,
        version: CONSENT_VERSION,
        createdAt: user.createdAt as Date,
        source: "seed",
      });
    });
  }
  return { users, businessProfiles, consents, names };
}
