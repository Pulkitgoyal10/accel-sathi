import type { Lang, SegCode } from "./aggregates";

export const DEMO_CODE = "246810"; // works only when OTP_MODE=demo (src/server/auth/demo.ts)

export interface Persona {
  key: "ramesh" | "kavya" | "gurpreet" | "anita" | "arjun";
  name: string;
  email: string;
  segment: SegCode;
  city: string;
  language: Lang;
  hasGstin: boolean;
  role: "user" | "reviewer";
  employees: number;
  sites: number;
}

/** Fixed, documented in docs/v2/DEMO_PERSONAS.md. Index in this array = profile slot. */
export const PERSONAS: readonly Persona[] = [
  { key: "ramesh", name: "Ramesh Kumar", email: "ramesh@demo.test", segment: "micro", city: "Ludhiana", language: "hi", hasGstin: false, role: "user", employees: 2, sites: 1 },
  { key: "kavya", name: "Dr. Kavya Rao", email: "kavya@demo.test", segment: "prof", city: "Bengaluru", language: "en", hasGstin: true, role: "user", employees: 6, sites: 1 },
  { key: "gurpreet", name: "Gurpreet Singh", email: "gurpreet@demo.test", segment: "mfg", city: "Ludhiana", language: "pa", hasGstin: true, role: "user", employees: 25, sites: 1 },
  { key: "anita", name: "Anita Deshmukh", email: "anita@demo.test", segment: "multi", city: "Pune", language: "en", hasGstin: true, role: "user", employees: 15, sites: 3 },
  { key: "arjun", name: "Reviewer Arjun", email: "arjun@demo.test", segment: "prof", city: "Delhi", language: "en", hasGstin: true, role: "reviewer", employees: 4, sites: 1 },
];
