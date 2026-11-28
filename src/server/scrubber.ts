import "server-only";

/**
 * src/server/scrubber.ts
 * Rigorous PII scrubber for user inputs before forwarding to LLM.
 * Redacts:
 * - Indian phone formats (+91, 0 prefix, 10-digit mobile, STD landlines, spaces, dashes)
 * - Emails
 * - PAN cards (10 alphanumeric)
 * - GSTIN (15 alphanumeric)
 * - Udyam registration numbers
 * - Aadhaar-like 12-digit numbers (continuous or spaced 4-4-4)
 * - Any 9+ digit runs
 * - Devanagari & Gurmukhi digit variants
 *
 * Hard Limit: Max 500 characters after scrubbing.
 */

export const MAX_SCRUBBED_INPUT_LENGTH = 500;

/**
 * Maps Devanagari (\u0966-\u096F) and Gurmukhi (\u0A66-\u0A6F) digits
 * 1-to-1 to ASCII 0-9 characters.
 * Preserves exact string length and index mapping.
 */
export function normalizeIndicDigits(text: string): string {
  return text
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966))
    .replace(/[\u0A66-\u0A6F]/g, (ch) => String(ch.charCodeAt(0) - 0x0A66));
}

interface Range {
  start: number;
  end: number;
}

/**
 * Finds all PII matches in text and replaces them with [removed].
 * Does not strip legitimate business counts (e.g. 5 employees, 2 sites, 6-digit pincodes).
 */
export function scrubPii(text: string | null | undefined): string {
  if (!text || typeof text !== "string") {
    return "";
  }

  const normalized = normalizeIndicDigits(text);
  const ranges: Range[] = [];

  // 1. Email addresses
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;
  let match: RegExpExecArray | null;
  while ((match = emailRegex.exec(normalized)) !== null) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }

  // 2. GSTIN (15 chars, allowing optional spaces/hyphens between segments)
  const gstinRegex = /(?<![A-Za-z0-9])\d{2}[\s\-]?[A-Za-z]{5}[\s\-]?\d{4}[\s\-]?[A-Za-z][\s\-]?[0-9A-Za-z][\s\-]?[Zz][\s\-]?[0-9A-Za-z](?![A-Za-z0-9])/g;
  while ((match = gstinRegex.exec(normalized)) !== null) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }

  // 3. Udyam Registration (UDYAM-XX-00-0000000)
  const udyamRegex = /(?<![A-Za-z0-9])UDYAM[\s\-]?[A-Za-z]{2}[\s\-]?\d{2}[\s\-]?\d{7}(?![A-Za-z0-9])/gi;
  while ((match = udyamRegex.exec(normalized)) !== null) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }

  // 4. PAN Card (5 uppercase letters, 4 digits, 1 uppercase letter)
  const panRegex = /(?<![A-Za-z0-9])[A-Za-z]{5}[\s\-]?\d{4}[\s\-]?[A-Za-z](?![A-Za-z0-9])/g;
  while ((match = panRegex.exec(normalized)) !== null) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }

  // 5. Indian mobile numbers (+91 / 0 prefix, 10 digits starting with 6-9, with optional spaces/hyphens)
  const phoneRegex = /(?<!\d)(?:\+?91[\s\-]?)?(?:0[\s\-]?)?[6-9]\d{2}[\s\-]?\d{3}[\s\-]?\d{4}(?!\d)/g;
  while ((match = phoneRegex.exec(normalized)) !== null) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }

  // 6. Alternative phone formats (5-5 split, e.g. 98765 43210 or +91-98765-43210)
  const phone55Regex = /(?<!\d)(?:\+?91[\s\-]?)?(?:0[\s\-]?)?[6-9]\d{4}[\s\-]?\d{5}(?!\d)/g;
  while ((match = phone55Regex.exec(normalized)) !== null) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }

  // 7. Landline with STD code (e.g. 011-23456789 or 022 23456789)
  const landlineRegex = /(?<!\d)0\d{2,4}[\s\-]?\d{6,8}(?!\d)/g;
  while ((match = landlineRegex.exec(normalized)) !== null) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }

  // 8. Aadhaar-like 12-digit numbers and any sequence of 9 or more digits with optional spaces/hyphens
  const ninePlusDigitRegex = /(?<![\d₹])(?:\d(?:[\s\-()]|\.(?=\d))*){9,}(?!\d)/g;
  while ((match = ninePlusDigitRegex.exec(normalized)) !== null) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }

  if (ranges.length === 0) {
    return text.slice(0, MAX_SCRUBBED_INPUT_LENGTH);
  }

  // Sort ranges by start position
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);

  // Merge overlapping and contiguous ranges
  const merged: Range[] = [];
  let current = ranges[0];
  for (let i = 1; i < ranges.length; i++) {
    const next = ranges[i];
    if (next.start <= current.end) {
      current.end = Math.max(current.end, next.end);
    } else {
      merged.push(current);
      current = next;
    }
  }
  merged.push(current);

  // Splice [removed] into the original text
  let result = "";
  let lastIndex = 0;
  for (const range of merged) {
    result += text.slice(lastIndex, range.start) + "[removed]";
    lastIndex = range.end;
  }
  result += text.slice(lastIndex);

  // Collapse consecutive [removed] tags if they appear right after each other
  const cleaned = result.replace(/(?:\[removed\]\s*)+/g, "[removed]");

  return cleaned.slice(0, MAX_SCRUBBED_INPUT_LENGTH);
}

/**
 * Checks whether user text contains any identifiable PII.
 */
export function containsPii(text: string | null | undefined): boolean {
  if (!text) return false;
  return scrubPii(text).includes("[removed]");
}
