import "server-only";

/** The fixed code for the seeded demo personas. Issued only when OTP_MODE=demo. Public on purpose. */
export const DEMO_PERSONA_CODE = "246810";

/** docs/v2/DEMO_PERSONAS.md. A test keeps this list equal to scripts/seed/personas.ts. */
export const DEMO_PERSONA_EMAILS = [
  "ramesh@demo.test",
  "kavya@demo.test",
  "gurpreet@demo.test",
  "anita@demo.test",
  "arjun@demo.test",
] as const;

export type OtpMode = "demo" | "live";

/** Anything other than exactly "demo" is live, so a missing or mistyped value fails closed. */
export function otpMode(raw: string | undefined = process.env.OTP_MODE): OtpMode {
  return raw === "demo" ? "demo" : "live";
}
