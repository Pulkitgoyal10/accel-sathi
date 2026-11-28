import "server-only";

/**
 * src/server/explanationGuard.ts
 * R4: last check on an AI-written explanation before a buyer sees it.
 *
 * Only what can mislead a buyer is checked (plan R4, "shrunk in review"):
 *   a. every rupee amount must be a price the rules engine produced,
 *   b. no banned claims (free / immediate / guarantee / "I chose") in en, hi, pa,
 *   c. at most 5 sentences and 600 characters.
 * Plain counts such as "15 of 25 products", "2 staff", "10%" or "24 months" are NOT checked,
 * so correct sentences are not pushed to the template.
 *
 * Pure function: no I/O, no logging. The caller logs the reason code only, never the text.
 */

import { YEARLY_DISCOUNT_PERCENT } from "@/domain/quote";
import type { StructuredSummaryForExplanation } from "./ai";

export const GUARD_MAX_SENTENCES = 5;
export const GUARD_MAX_CHARS = 600;

export type GuardReason =
  | "RUPEE_AMOUNT"
  | "BANNED_FREE"
  | "BANNED_IMMEDIATE"
  | "BANNED_GUARANTEE"
  | "BANNED_AI_CHOSE"
  | "TOO_MANY_SENTENCES"
  | "TOO_LONG";

export type GuardResult = { ok: true } | { ok: false; reason: GuardReason };

/** Devanagari (०-९) and Gurmukhi (੦-੯) digits → ASCII. */
export function normaliseDigits(s: string): string {
  return s.replace(/[०-९੦-੯]/g, (ch) => {
    const code = ch.charCodeAt(0);
    const base = code >= 0x0a66 ? 0x0a66 : 0x0966;
    return String(code - base);
  });
}

/** Nukta marks (़ ਼) are dropped so "मुफ़्त" and "मुफ्त", "ਮੁਫ਼ਤ" and "ਮੁਫਤ" match the same pattern. */
export function stripNukta(s: string): string {
  return s.replace(/[़਼]/g, "");
}

const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)`;
// Currency written before the number: ₹1,697 · Rs. 1697 · INR 1697 · रु 1697 · रुपये 1697 · ਰੁ 1697 · ਰੁਪਏ 1697
const RUPEE_BEFORE = new RegExp(
  String.raw`(?:₹|\bRs\.?|\bINR\b|\brupees?\b|रुपये|रुपए|रु\.?|ਰੁਪਏ|ਰੁਪਈਏ|ਰੁ\.?)\s*` + NUM,
  "gi"
);
// Currency written after the number: 1,697 rupees · 1697 रुपये · 1697 ਰੁਪਏ
const RUPEE_AFTER = new RegExp(NUM + String.raw`\s*(?:\/-\s*)?(?:rupees?\b|रुपये|रुपए|ਰੁਪਏ|ਰੁਪਈਏ)`, "gi");

/** All rupee amounts in the text, as numbers. Exported for tests. */
export function findRupeeAmounts(text: string): number[] {
  const t = normaliseDigits(text);
  const out: number[] = [];
  for (const re of [RUPEE_BEFORE, RUPEE_AFTER]) {
    re.lastIndex = 0;
    for (const m of t.matchAll(re)) {
      const n = Number(m[1].replace(/,/g, ""));
      if (Number.isFinite(n)) out.push(n);
    }
  }
  return out;
}

/** The only rupee amounts an explanation may mention: prices the rules engine produced. */
export function allowedRupeeAmounts(summary: StructuredSummaryForExplanation): Set<number> {
  const allowed = new Set<number>();
  for (const item of summary.bundleItems) allowed.add(item.monthlyInr);
  allowed.add(summary.monthlyTotalInr);
  // Same formula as quote().yearlyPlan.monthlyEquivalentInr.
  allowed.add(Math.round(summary.monthlyTotalInr * Math.max(0, 1 - YEARLY_DISCOUNT_PERCENT / 100)));
  allowed.add(summary.setupFeeInr);
  return allowed;
}

export const BANNED_CLAIMS: Array<{ reason: GuardReason; re: RegExp }> = [
  // free / मुफ्त / ਮੁਫ਼ਤ
  // (No bare "फ्री"/"ਫਰੀ": they occur inside place names such as ਫਰੀਦਕੋਟ.)
  { reason: "BANNED_FREE", re: /(?<!\btoll[\s-]?)\bfree\b|मुफ्त|मुफत|निःशुल्क|निशुल्क|ਮੁਫਤ/i },
  // immediate / instant / तुरंत / ਤੁਰੰਤ
  { reason: "BANNED_IMMEDIATE", re: /\bimmediate(?:ly)?\b|\binstant(?:ly)?\b|तुरंत|तुरन्त|फौरन|ਤੁਰੰਤ|ਫੌਰਨ/i },
  // guarantee / गारंटी / ਗਾਰੰਟੀ
  { reason: "BANNED_GUARANTEE", re: /\bguarantee[sd]?\b|गारंटी|गारन्टी|ਗਾਰੰਟੀ/i },
  // "I chose" / "मैंने ... चुना" / "ਮੈਂ ... ਚੁਣਿਆ" — the rules engine chose, never the AI.
  {
    reason: "BANNED_AI_CHOSE",
    re: /\bI\s+(?:have\s+|'ve\s+)?(?:chose|chosen|picked|selected|decided)\b|\bI've\s+(?:chosen|picked|selected|decided)\b|मैंने[^।.!?]*चुन|ਮੈਂ[^।.!?]*ਚੁਣ/i,
  },
];

function countSentences(text: string): number {
  // "Rs." is a currency mark, not a sentence end.
  const t = text.replace(/\bRs\./gi, "Rs").trim();
  if (t.length === 0) return 0;
  return t.split(/[.!?।॥]+(?=\s|$)/).filter((s) => s.trim().length > 0).length;
}

export function checkExplanation(
  text: string,
  summary: StructuredSummaryForExplanation,
  // The banned lists for all three languages are always applied: a model asked for Hindi can
  // still answer in English. The parameter is kept for the plan's signature and future use.
  _lang: "en" | "hi" | "pa" = "en"
): GuardResult {
  if (text.length > GUARD_MAX_CHARS) return { ok: false, reason: "TOO_LONG" };
  if (countSentences(text) > GUARD_MAX_SENTENCES) return { ok: false, reason: "TOO_MANY_SENTENCES" };

  const plain = stripNukta(text);
  for (const { reason, re } of BANNED_CLAIMS) {
    if (re.test(plain)) return { ok: false, reason };
  }

  const allowed = allowedRupeeAmounts(summary);
  for (const amount of findRupeeAmounts(text)) {
    if (!allowed.has(amount)) return { ok: false, reason: "RUPEE_AMOUNT" };
  }

  return { ok: true };
}
