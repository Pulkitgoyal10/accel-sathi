/** Which products are ticked for comparison. Kept in this tab only (sessionStorage). */

export const MAX_COMPARE = 3;
export const MIN_COMPARE = 2;
export const COMPARE_KEY = "accel_sathi_compare_v1";
export const COMPARE_EVENT = "accel:compare-changed";

const PRODUCT_ID = /^P\d{2}$/;

/** Adds or removes an ID. A fourth product is refused: the list comes back unchanged. */
export function toggleCompare(ids: readonly string[], id: string): string[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return ids.length >= MAX_COMPARE ? [...ids] : [...ids, id];
}

export interface ParsedCompare {
  ids: string[];
  /** More than MAX_COMPARE valid products were asked for, so the rest were left out. */
  truncated: boolean;
  /** Something in the list was not a known product. */
  unknown: boolean;
}

/** Reads ?ids=P01,P02. Only exact catalogue IDs count, once each, at most MAX_COMPARE. */
export function parseCompareIds(param: unknown, known: ReadonlySet<string>): ParsedCompare {
  const raw = typeof param === "string" ? param.slice(0, 200).split(",").filter(Boolean) : [];
  const valid = [...new Set(raw.filter((id) => PRODUCT_ID.test(id) && known.has(id)))];
  return {
    ids: valid.slice(0, MAX_COMPARE),
    truncated: valid.length > MAX_COMPARE,
    unknown: raw.some((id) => !known.has(id)),
  };
}

export const compareUrl = (ids: readonly string[]) => `/compare?ids=${ids.join(",")}`;

export function readCompare(): string[] {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(COMPARE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((x): x is string => typeof x === "string" && PRODUCT_ID.test(x)))].slice(0, MAX_COMPARE);
  } catch {
    return [];
  }
}

export function saveCompare(ids: readonly string[]): void {
  try {
    sessionStorage.setItem(COMPARE_KEY, JSON.stringify(ids.slice(0, MAX_COMPARE)));
  } catch {
    // Storage unavailable: the selection lasts until the page changes.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(COMPARE_EVENT));
}
