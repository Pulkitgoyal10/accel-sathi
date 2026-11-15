/**
 * src/domain/gstin.ts
 * Pure TypeScript GSTIN validation, checksum, masking and typo near-match.
 * Zero I/O, zero external dependencies.
 */

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * Maps a single character (0-9, A-Z) to its value 0-35.
 * Returns -1 if invalid character.
 */
export function charToValue(char: string): number {
  return CHARS.indexOf(char.toUpperCase());
}

/**
 * Maps a value 0-35 back to character.
 */
export function valueToChar(val: number): string {
  if (val < 0 || val >= 36) return "";
  return CHARS[val];
}

/**
 * Calculates the checksum character for the first 14 characters of a GSTIN.
 *
 * Algorithm (Luhn mod 36 variant for GSTIN):
 * Map characters 0-9A-Z to values 0-35.
 * For i from 0 to 13:
 *   v = value(char i) * (1 if i is even else 2)
 *   sum += floor(v / 36) + (v mod 36)
 * checkValue = (36 - (sum mod 36)) mod 36
 * Returns character corresponding to checkValue.
 */
export function calculateGstinChecksum(input14: string): string {
  if (input14.length < 14) return "";
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const vVal = charToValue(input14[i]);
    if (vVal === -1) return "";
    const multiplier = i % 2 === 0 ? 1 : 2;
    const v = vVal * multiplier;
    sum += Math.floor(v / 36) + (v % 36);
  }
  const checkValue = (36 - (sum % 36)) % 36;
  return valueToChar(checkValue);
}

/**
 * Validates format and checksum of a 15-character GSTIN.
 * Note: embedded PAN 4th char 'X' in synthetic data is accepted by the regex.
 */
export function isValidGstin(gstin: string): boolean {
  if (typeof gstin !== "string") return false;
  const upper = gstin.trim().toUpperCase();
  if (upper.length !== 15) return false;
  if (!GSTIN_REGEX.test(upper)) return false;
  return calculateGstinChecksum(upper) === upper[14];
}

/**
 * Masks a GSTIN: first 2 + 9 bullets + last 4.
 * Example: "32TTNXB7384T1ZW" -> "32•••••••••T1ZW"
 */
export function maskGstin(gstin: string): string {
  const clean = gstin.trim();
  if (clean.length < 6) return clean;
  const first2 = clean.slice(0, 2);
  const last4 = clean.slice(-4);
  return `${first2}•••••••••${last4}`;
}

export interface NearMatchCandidate {
  gstinMasked: string;
  tradeName: string;
  city: string;
}

export type RegistryLookupFn = (candidate: string) => { tradeName: string; city: string } | null;

/**
 * Proposes candidate GSTINs when a user enters an invalid or typo GSTIN.
 * Only proposes a candidate if:
 * 1. It differs by exactly one character from the input;
 * 2. It passes both regex and checksum validation;
 * 3. It exists in the registry.
 *
 * Returns masked GSTIN, trade name and city only (never legal or proprietor name).
 */
export function nearMatchCandidates(
  input: string,
  registryLookup: RegistryLookupFn
): NearMatchCandidate[] {
  const clean = input.trim().toUpperCase();
  if (clean.length !== 15) return [];

  const candidates: NearMatchCandidate[] = [];
  const seenGstins = new Set<string>();

  for (let pos = 0; pos < 15; pos++) {
    const originalChar = clean[pos];
    for (let c = 0; c < 36; c++) {
      const char = CHARS[c];
      if (char === originalChar) continue;

      const candidate = clean.slice(0, pos) + char + clean.slice(pos + 1);
      if (seenGstins.has(candidate)) continue;

      if (isValidGstin(candidate)) {
        const record = registryLookup(candidate);
        if (record) {
          seenGstins.add(candidate);
          candidates.push({
            gstinMasked: maskGstin(candidate),
            tradeName: record.tradeName,
            city: record.city,
          });
        }
      }
    }
  }

  return candidates;
}
