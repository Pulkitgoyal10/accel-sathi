/**
 * Client search for /products: Fuse.js over name, highlights and category in the active locale,
 * plus a small Hinglish synonym table. It only finds products; it never filters by eligibility.
 */
import Fuse from "fuse.js";
import { findProducts } from "@/domain/productTerms";

export interface SearchDoc {
  productId: string;
  name: string;
  highlights: string[];
  category: string;
}

/** Each group is interchangeable: typing any word in it also searches the others. */
export const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ["wifi", "wi-fi", "वाईफाई", "वाई-फाई", "वाई-फ़ाई", "ਵਾਈਫਾਈ", "ਵਾਈ-ਫਾਈ", "ਵਾਈ-ਫ਼ਾਈ"],
  ["camera", "cctv", "कैमरा", "ਕੈਮਰਾ"],
  ["bill", "billing", "बिल", "बिलिंग", "ਬਿੱਲ", "ਬਿਲਿੰਗ"],
  ["internet", "net", "इंटरनेट", "ਇੰਟਰਨੈੱਟ"],
  ["fibre", "fiber", "फ़ाइबर", "फाइबर", "ਫ਼ਾਈਬਰ", "ਫਾਈਬਰ"],
  ["phone", "call", "फ़ोन", "फोन", "ਫ਼ੋਨ", "ਫੋਨ"],
  ["website", "वेबसाइट", "ਵੈੱਬਸਾਈਟ"],
  ["email", "ईमेल", "ਈਮੇਲ"],
  ["backup", "बैकअप", "ਬੈਕਅੱਪ"],
  ["gadi", "gaadi", "vehicle", "वाहन", "गाड़ी", "ਵਾਹਨ", "ਗੱਡੀ"],
];

/** Nukta spellings vary a lot in typed Hindi and Punjabi, so both sides drop the nukta. */
export function normalizeText(s: string): string {
  return s.normalize("NFD").replace(/[़਼]/g, "").normalize("NFC").toLowerCase().trim();
}

/** The word itself plus every word in any synonym group it belongs to. */
export function expandTerm(term: string): string[] {
  const word = normalizeText(term);
  const out = new Set([word]);
  for (const group of SYNONYM_GROUPS) {
    const normalized = group.map(normalizeText);
    if (normalized.includes(word)) for (const w of normalized) out.add(w);
  }
  return [...out];
}

export function buildSearchIndex(docs: readonly SearchDoc[]) {
  const fuse = new Fuse(
    docs.map((d) => ({
      productId: d.productId,
      name: normalizeText(d.name),
      highlights: d.highlights.map(normalizeText),
      category: normalizeText(d.category),
    })),
    {
      includeScore: true,
      ignoreLocation: true,
      threshold: 0.25,
      minMatchCharLength: 2,
      keys: [
        { name: "name", weight: 0.5 },
        { name: "highlights", weight: 0.35 },
        { name: "category", weight: 0.15 },
      ],
    }
  );
  return Object.assign(fuse, { productIds: new Set(docs.map((d) => d.productId)) });
}

export type SearchIndex = ReturnType<typeof buildSearchIndex>;

/** Words that say nothing about which product is wanted. */
const FILLER = new Set(
  "i we a an the my our me for of to in is are do you need needs want wants show tell about give looking buy get new best some any please mujhe chahiye ke liye hai ka ki".split(" ")
);

/**
 * Product IDs for a query. A product named in the shop vocabulary wins, so whole sentences work.
 * Otherwise: product IDs that match every word of the query (through the word itself or a synonym),
 * best first. An empty query returns null, which means "do not filter".
 */
export function searchProducts(index: SearchIndex, query: string): string[] | null {
  const typed = normalizeText(query).split(/\s+/).filter(Boolean);
  if (typed.length === 0) return null;

  const named = findProducts(query).narrowedIds.filter((id) => index.productIds.has(id));
  if (named.length) return named;

  const meaningful = typed.filter((w) => !FILLER.has(w));
  const words = meaningful.length ? meaningful : typed;

  let scores: Map<string, number> | null = null;
  for (const word of words) {
    const best = new Map<string, number>();
    for (const variant of expandTerm(word)) {
      // Very short variants are matched exactly as whole words, or fuzziness would match anything.
      for (const hit of index.search(variant)) {
        const score = hit.score ?? 1;
        const id = hit.item.productId;
        if (score < (best.get(id) ?? Number.POSITIVE_INFINITY)) best.set(id, score);
      }
    }
    if (scores === null) scores = best;
    else {
      const merged = new Map<string, number>();
      for (const [id, s] of scores) if (best.has(id)) merged.set(id, s + best.get(id)!);
      scores = merged;
    }
  }
  return [...scores!].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([id]) => id);
}

export const SEARCH_SUGGESTIONS = {
  en: ["wifi", "camera", "bill"],
  hi: ["वाई-फाई", "कैमरा", "बिल"],
  pa: ["ਵਾਈ-ਫਾਈ", "ਕੈਮਰਾ", "ਬਿੱਲ"],
} as const;
