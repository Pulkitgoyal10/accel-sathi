/**
 * src/domain/udyam.ts
 * Pure TypeScript Udyam registration number validation and masking.
 * Zero I/O, zero external dependencies.
 */

export const UDYAM_REGEX = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;

/**
 * Validates Udyam registration format.
 * Format: UDYAM-{STATE_2_LETTERS}-{DISTRICT_2_DIGITS}-{7_DIGITS}
 * Example: UDYAM-KL-00-3078801
 */
export function isValidUdyam(udyam: string): boolean {
  if (typeof udyam !== "string") return false;
  return UDYAM_REGEX.test(udyam.trim().toUpperCase());
}

/**
 * Masks Udyam registration number.
 * Preserves state code and last 3 or 4 digits, masking district and middle run.
 * Example: "UDYAM-KL-00-3078801" -> "UDYAM-KL-••-••••801"
 */
export function maskUdyam(udyam: string): string {
  const clean = udyam.trim().toUpperCase();
  const match = clean.match(/^UDYAM-([A-Z]{2})-\d{2}-\d{4}(\d{3})$/);
  if (match) {
    return `UDYAM-${match[1]}-••-••••${match[2]}`;
  }
  if (clean.length > 8) {
    return clean.slice(0, 8) + "••-••••" + clean.slice(-3);
  }
  return clean;
}

export interface UdyamNearMatchCandidate {
  udyamMasked: string;
  enterpriseName: string;
  city: string;
}

export type UdyamRegistryLookupFn = (candidate: string) => { enterpriseName: string; city: string } | null;

/**
 * Proposes candidate Udyam numbers when a user has a one-character typo.
 * Only returns matches that differ by 1 character, match the format, and exist in registry.
 */
export function nearMatchUdyam(
  input: string,
  registryLookup: UdyamRegistryLookupFn
): UdyamNearMatchCandidate[] {
  const clean = input.trim().toUpperCase();
  if (clean.length !== 19) return [];

  const candidates: UdyamNearMatchCandidate[] = [];
  const seen = new Set<string>();

  const CHARS_ALL = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  for (let pos = 0; pos < clean.length; pos++) {
    // Only attempt mutation on mutable positions (skip "UDYAM-" and hyphens)
    if (clean[pos] === "-") continue;
    if (pos < 6) continue; // Keep "UDYAM-" intact

    for (let c = 0; c < CHARS_ALL.length; c++) {
      const char = CHARS_ALL[c];
      if (char === clean[pos]) continue;

      const candidate = clean.slice(0, pos) + char + clean.slice(pos + 1);
      if (seen.has(candidate)) continue;

      if (isValidUdyam(candidate)) {
        const record = registryLookup(candidate);
        if (record) {
          seen.add(candidate);
          candidates.push({
            udyamMasked: maskUdyam(candidate),
            enterpriseName: record.enterpriseName,
            city: record.city,
          });
        }
      }
    }
  }

  return candidates;
}
