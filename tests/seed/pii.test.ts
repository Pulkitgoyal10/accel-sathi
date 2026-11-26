// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { decryptPII } from "../../src/server/db/crypto";
import { TEST_PII_KEY } from "../helpers/pg";
import { seedFresh, rowsOf, type Seeded } from "./helpers";

let s: Seeded;
beforeAll(async () => {
  s = await seedFresh();
}, 120_000);
afterAll(() => s?.close());

const PHONE = /(?<![\d])(?:\+?91[\s-]?)?[6-9]\d{9}(?![\d])/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const GSTIN = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/;
const LONG_DIGITS = /\d{9,}/;
/** Anonymous users' stand-in address, built from the row id: not anyone's email. */
const ANON_STAND_IN = new RegExp("^anon-usr_[0-9]+@pii[.]invalid$");
const TABLES = [
  "users", "business_profiles", "consents", "saved_quotes", "orders", "order_items", "order_events", "payments",
  "notifications", "kyc_cases", "handoffs", "events", "daily_funnel_stats", "audit_log",
];

/** Hashes, ciphertext and object ids are random hex/base64: strip them so digit runs inside them are not mistaken for numbers. */
const strip = (t: string) => t.replace(/[0-9a-f]{24,}/g, "").replace(/v1\.[\w-]+\.[\w-]+\.[\w-]+/g, "");

function scan(label: string, raw: string) {
  const text = strip(raw);
  expect(PHONE.test(text), `${label}: raw phone number`).toBe(false);
  expect(GSTIN.test(text), `${label}: full GSTIN`).toBe(false);
  expect(LONG_DIGITS.test(text), `${label}: 9+ digit run`).toBe(false);
  for (const m of text.match(EMAIL) ?? []) expect(m.endsWith("@demo.test") || ANON_STAND_IN.test(m), `${label}: email ${m}`).toBe(true);
}

describe("no raw personal data anywhere", () => {
  it("every Postgres table passes the regex scan", async () => {
    for (const t of TABLES) {
      const rows = await rowsOf(s, `select * from ${t}`);
      expect(rows.length, t).toBeGreaterThan(0);
      scan(`postgres.${t}`, JSON.stringify(rows));
    }
  });

  it("every Mongo collection passes the regex scan", async () => {
    for (const c of ["product_content", "doc_extractions", "offers", "nudge_rules", "notification_templates", "sim_runs"]) {
      const docs = await s.mongo.collection(c).find({}).toArray();
      scan(`mongo.${c}`, JSON.stringify(docs));
    }
  });

  it("encrypted columns hold only demo.test emails and masked phones", async () => {
    const users = await rowsOf(s, "select email, email_enc, phone_enc, email_hash, phone_hash from users where is_anonymous = false");
    expect(users.length).toBeGreaterThan(5);
    for (const u of users) {
      expect(decryptPII(String(u.email_enc), TEST_PII_KEY)).toMatch(/@demo\.test$/);
      expect(String(u.email)).toBe(`${u.email_hash}@pii.invalid`);
      expect(decryptPII(String(u.phone_enc), TEST_PII_KEY)).toMatch(/^\+91 •{6} \d{4}$/);
      expect(String(u.email_hash)).toMatch(/^[0-9a-f]{64}$/);
      expect(String(u.phone_hash)).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("GSTINs are stored masked (first 2 + 9 bullets + last 4) plus a hash, never in full", async () => {
    const rows = await rowsOf(s, "select gstin_masked, gstin_hash, has_gstin from business_profiles");
    for (const r of rows) {
      if (!r.has_gstin) {
        expect(r.gstin_masked).toBeNull();
        continue;
      }
      expect(String(r.gstin_masked)).toMatch(/^\d{2}•{9}[0-9A-Z]{4}$/);
      expect(String(r.gstin_hash)).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("anonymous users carry no contact details at all", async () => {
    const anon = await rowsOf(s, "select * from users where is_anonymous = true");
    expect(anon.length).toBeGreaterThan(0);
    // Better Auth needs an address and a name: the address is a stand-in made from the row id, not a contact.
    for (const u of anon) {
      expect([u.email_enc, u.email_hash, u.phone_hash, u.phone_enc]).toEqual([null, null, null, null]);
      expect([u.name, u.email]).toEqual(["Anonymous", `anon-${u.id}@pii.invalid`]);
    }
  });
});
