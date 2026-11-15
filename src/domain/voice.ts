/**
 * src/domain/voice.ts
 * Web Speech API configuration and helpers for Accel Sathi.
 * Client-safe (no server-only imports).
 */

/**
 * Maps app locale code to BCP-47 speech recognition language tag.
 */
export function speechLang(locale: string): "hi-IN" | "pa-IN" | "en-IN" {
  if (locale === "hi") return "hi-IN";
  if (locale === "pa") return "pa-IN";
  return "en-IN";
}

/**
 * Sanitizes voice transcript client-side before updating input state:
 * removes phone numbers, emails, GSTINs, and 9+ digit runs, and truncates to 500 chars.
 * Full authoritative scrubbing is also re-executed on the server in /api/advisor.
 */
export function sanitizeVoiceTranscript(transcript: string): string {
  if (!transcript) return "";
  let clean = transcript;
  // Emails
  clean = clean.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[removed]");
  // GSTINs (15 chars)
  clean = clean.replace(/\b[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}\b/gi, "[removed]");
  // 10-digit phones / 9+ digit runs
  clean = clean.replace(/\b(?:\+91[\-\s]?)?[6-9]\d{9}\b/g, "[removed]");
  clean = clean.replace(/\b\d{9,}\b/g, "[removed]");
  return clean.slice(0, 500);
}
