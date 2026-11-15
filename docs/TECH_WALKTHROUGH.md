# Accel Sathi — Technical Architecture & Request Walkthrough

**Project:** Accel Sathi · Airtel SYNC | YTL Hackathon 2026 (Track A "Project Udyam Digital")  
**Design Standard:** Mobile-First · Hindi-First · GSTIN-Optional · Zero-Storage Architecture  

---

## 1. Technology Stack

- **Framework:** Next.js 15 (App Router, Server Components + React 19 Client Components)
- **Language:** TypeScript 5 (Strict mode, zero unvalidated `any`)
- **Styling:** Tailwind CSS with custom "Sathi" palette (Ink `#0F1A2E`, Brand Red `#E4002B`, Tint `#FDECEF`)
- **Typography:** Self-hosted `next/font` (Inter, Noto Sans Devanagari, Noto Sans Gurmukhi)
- **State Management & Cryptography:** Client tab memory (`sessionStorage`) + `jose` HS256 signed stateless tokens
- **Schema Validation:** Zod on all inbound/outbound API routes and domain boundaries
- **AI Engine:** Google Gemini (`gemini-3.8-flash` primary with automatic single fallback to `gemini-3.5-flash-lite`, and deterministic fallback to template engine)
- **Voice Typing:** Native Browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) with client-side sanitization
- **Rate Limiting:** Sliding-window rate limiter (in-memory + Upstash Redis integration option) with salted SHA-256 IP hashing

---

## 2. Directory Structure

```
accel-sathi/
├── docs/                   # Full technical specifications, security audit, demo scripts, QA
├── e2e/                    # Playwright end-to-end tests across 5 mobile & desktop viewports
├── public/                 # Web manifest, icons, robots.txt, specimen thumbnails
├── scripts/                # Offline aggregates builder, data packager, with-server helper
├── src/
│   ├── app/                # Next.js App Router routes
│   │   ├── api/            # Serverless endpoints (/advisor, /quote, /order, /kyc, /tracker, /health)
│   │   ├── journey/        # 5-step primary web journey
│   │   ├── whatsapp/       # Conversational WhatsApp web simulation
│   │   ├── impact/         # Commercial funnel analysis and scenario models
│   │   ├── console/        # Field sales agent workbench
│   │   └── trust/          # DPDP Act 2023 zero-storage architecture documentation
│   ├── components/         # Reusable UI primitives, Stepper, AppShell, DemoMenu
│   ├── context/            # LocaleContext (en, hi, pa) with real-time translation switch
│   ├── domain/             # Pure TypeScript deterministic business rules (DECIDE layer)
│   │   ├── bundle.ts       # Bundle construction and product dependency resolution
│   │   ├── eligibility.ts  # City tier and employee eligibility matrix
│   │   ├── gstin.ts        # Modulo 36 checksum validator and typo suggestions
│   │   ├── kyc.ts          # Multi-document cross-validation and discrepancy detection
│   │   ├── quote.ts        # Transparent billing and Sathi receipt generator
│   │   ├── tracker.ts      # Multi-stage installation schedule calculation
│   │   └── voice.ts        # Locale language mapping and client transcript sanitization
│   ├── i18n/               # Flattened localization dictionaries (en.json, hi.json, pa.json)
│   └── server/             # Server-only logic (EXPLAIN & FORGET layer)
│       ├── ai.ts           # Gemini integration, daily usage caps, model fallbacks
│       ├── scrubber.ts     # Authoritative pre-AI PII redactor (phones, emails, IDs)
│       ├── ratelimit.ts    # Salted IP sliding-window rate limiters
│       ├── routeHandler.ts # Safe API response builder with 10 KB limit & security headers
│       └── specimens/      # Synthetic applicant documents (K01 to K12)
└── tests/                  # Vitest unit & domain test suite (16 test suites, 165+ tests)
```

---

## 3. End-to-End Request Flows (Steps 1 to 5)

### Step 1: GSTIN Verification or Skip
- **Action:** User enters a 15-character GSTIN or clicks "I don't have a GSTIN".
- **Execution:**
  - If skipped: user advances immediately; 15 of 25 catalogue products are flagged GST-free.
  - If entered: `POST /api/lookup/gstin` checks Luhn-style modulo 36 checksum. Valid format is matched against the synthetic registry in constant time.
  - If a 1-character typo is detected, a non-binding suggestion is returned (`DID_YOU_MEAN`).
  - Response returns masked identifier (e.g., `03•••••••••1ZB`) and trade name only.

### Step 2: Sathi Advises (Dual Path: Voice + AI)

```
[User Mic Tap]
       │
       ▼
[Web Speech API] (Browser native; en-IN / hi-IN / pa-IN)
       │
       ▼
[Client Sanitizer] (Redacts phones/emails/GSTINs, limits to 500 chars)
       │
       ▼
[POST /api/advisor]
       │
       ▼
[Server-Only PII Scrubber] (Deep regex redaction of 9+ digit runs, Devanagari numerals)
       │
       ▼
[Gemini AI Advisor] (gemini-3.8-flash; system prompt treats input as UNTRUSTED DATA)
       │
  (Fallback if quota/404/invalid JSON)
       │
       ▼
[gemini-3.5-flash-lite OR Template Fallback]
       │
       ▼
[Pure Domain Bundle Engine] (src/domain/bundle.ts calculates items & transparent monthly rate)
```

### Step 3: Quote & Price (Transparent Sathi Receipt)
- **Execution:** `POST /api/quote` computes the exact monthly bundle total, zero-hidden-fee setup cost, hardware bundle breakdown, and rule citations (`receiptRules`).
- **Guarantee:** Prices are never calculated by the LLM. Domain rules determine prices identically regardless of user phrasing.

### Step 4: Smart KYC (Specimens K01 to K12)
- **Consent:** User accepts DPDP Act 2023 purpose specifications (`POST /api/consent` returns signed consent token).
- **Evaluation:** `POST /api/kyc/evaluate` cross-references 4 synthetic document types (GST, Udyam, ID, Address Proof) against registry records.
- **Outcomes:** Returns deterministic status pill (`Valid`, `Needs confirmation`, `Incomplete`, `Failed`, or `Human review`).

### Step 5: Live Installation Tracker & Order Confirmation
- **Mandate:** Simulated UPI AutoPay mandate card confirms first debit only after line activation.
- **Order Placement:** `POST /api/order` issues an order reference code and signed token.
- **Tracker Timeline:** `GET /api/tracker` delivers a 5-to-8 day timeline with accelerated demo playback ("demo speed") and simulated WhatsApp status pings.

---

## 4. Real vs. Simulated Architecture

| Component | Status | Implementation Details |
|---|---|---|
| **Rules Engine & Eligibility** | REAL | Deterministic pure TypeScript functions in `src/domain/` with 100% test coverage. |
| **GSTIN Modulo 36 Checksum** | REAL | Real ISO 7064 Mod 37,36 validation algorithm matching Indian GSTIN specs. |
| **Pre-AI PII Scrubber** | REAL | Multi-pattern regex redacting phones, emails, PAN, GSTIN, Aadhaar, and Devanagari numerals. |
| **Gemini Integration** | REAL | `@google/genai` calls to `gemini-3.8-flash` with fallback to `gemini-3.5-flash-lite` and templates. |
| **Web Speech API Voice Input** | REAL | Native browser speech recognition with language matching (`hi-IN`, `pa-IN`, `en-IN`). |
| **Stateless Security Tokens** | REAL | Cryptographic `jose HS256` signed JWTs with expiration and purpose scoping. |
| **Government Registries (GST/Udyam)** | SIMULATED | Static server-side synthetic records for 12 test businesses; timing-safe lookups. |
| **Document OCR Engine** | SIMULATED | Pre-extracted synthetic field metadata with confidence scores in `kyc_extracted.json`. |
| **Aadhaar e-Sign & DigiLocker** | SIMULATED | Interactive modal workflow with explicit signatory confirmation. |
| **UPI AutoPay Mandate** | SIMULATED | Realistic mandate card showing monthly limits; zero actual banking fields required. |
| **WhatsApp Notification Engine** | SIMULATED | Interactive UI notifications and conversational mirror at `/whatsapp`. |

---

## 5. Security & Privacy Guarantees

1. **Zero Data at Rest:** No persistent database of user identities, chats, or documents.
2. **Strict CSP & Permissions-Policy:** No third-party origins, scripts, or fonts. Microphone allowed only for same-origin (`microphone=(self)`).
3. **No Secret Leaks:** Keys reside strictly in server environment variables. Zero leakage into client bundles verified by `check:secrets`.
