# Accel Sathi (एक्सेल साथी)

> **Airtel SYNC \| YTL Hackathon 2026 · Track A: "Project Udyam Digital"**  
> A mobile-first, Hindi-first, GSTIN-optional digital journey for India's small businesses to discover transparent telecom bundles, complete business KYC, and track installation in one sitting.

[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue.svg)](https://www.typescriptlang.org/)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-black.svg)](https://nextjs.org/)
[![Playwright](https://img.shields.io/badge/Playwright-E2E%20at%20360%20%7C%20390%20%7C%201280%20px-green.svg)](https://playwright.dev/)
[![A11y](https://img.shields.io/badge/WCAG-AA%20target-success.svg)](https://www.w3.org/WAI/WCAG2AA-Conformance)
[![Security](https://img.shields.io/badge/DPDP%202023-Zero--Storage-blueviolet.svg)](docs/PRIVACY_NOTE.md)

---

## 1. What is Accel Sathi?

In the case's 5,000 synthetic leads (`src/data/aggregates.json`), 1,466 had no GSTIN, and only 2.0% of those activated against 9.6% of leads with one. Drops cluster around field visits, confusing quotes and KYC paperwork. The data is fictional.

**Accel Sathi** transforms enterprise telecom onboarding with three core pillars:
1. **GSTIN-Optional Inclusion**: 15 out of 25 enterprise connectivity and software products need no GST registration (rule `R_GSTIN`), so a shop or clinic without a GSTIN can still get a quote.
2. **One Transparent Price**: an itemised monthly receipt computed by the rules, with any one-time setup fee shown separately and an optional 10% yearly-billing discount. The price is signed, and anyone can re-check it at `/verify`.
3. **Smart KYC & Live Tracking**: self-serve document checks on simulated specimens (registries, OCR, DigiLocker and e-sign are simulated and tagged), with a name mismatch sent to human review, and a milestone tracker. How long this takes a real owner has not been measured.

---

## 2. Core Architecture Principle: "Explain, Decide, Forget"

```mermaid
flowchart LR
    A["User Input (Text / Voice / Specimen)"] --> B["EXPLAIN (LLM / Gemini)"]
    B -->|"Structured Object (No Prices / Rules)"| C["DECIDE (Pure TypeScript Domain)"]
    C -->|"Determined Bundle & Quote"| D["FORGET (Zero-Storage Server)"]
    D -->|"Stateless Signed HMAC Tokens"| E["Client Tab (Browser Session Only)"]
```

1. **Explain**: Generative AI (`@google/genai`; default model `gemini-3.8-flash`, set by `GEMINI_MODEL`) is strictly an explainer and parser. It converts messy user natural language into schema-validated JSON and provides conversational explanations in English, Hindi, and Punjabi. **The LLM never sets prices, eligibility, or KYC outcomes and has no tool-calling privileges.**
2. **Decide**: Deterministic, pure TypeScript domain logic in `src/domain/` with zero I/O and zero framework dependencies. Identical inputs yield identical outputs, accompanied by transparent rule IDs and plain-language justifications.
3. **Forget**: Zero personal data stored on the server. No customer database, no user accounts, and no saved documents or chats. State lives exclusively in the user's browser session. Authorized transactions rely on short-lived, cryptographically signed HMAC tokens (`consentToken`, `orderToken`).

---

## 3. Real vs. Simulated Components

To ensure complete transparency during hackathon evaluation, all synthetic elements are clearly tagged in the UI with a `Simulated` pill:

| System Component | Nature | Description |
|:---|:---:|:---|
| **Domain Pricing Engine** | **REAL** | Pure TypeScript bundle builder, volume tier discount calculator, and setup fee logic (`src/domain/`). |
| **GSTIN Checksum & Near-Match** | **REAL** | Full Modulo 36 Luhn-variant checksum algorithm and single-character typo suggestion engine (`src/domain/gstin.ts`). |
| **DPDP Token Cryptography** | **REAL** | HS256 signed tokens using `jose`: consent and quote tokens expire in 2 hours, order tokens in 72 hours. A token whose payload is edited fails verification (`/verify`, `/break-it`). |
| **Security Hardening** | **REAL** | CSP with dynamic nonces, PII scrubber (Indian phones, PAN, GSTIN, Aadhaar runs), 10 KB body ceiling, and rate limiting with SHA-256 salted keys. |
| **Accessibility & Performance** | **REAL** | WCAG AA contrast as a design target, 44px tap targets, no horizontal scroll (E2E-checked), axe checks on the journey in E2E, and mobile Lighthouse on 2026-11-15: Performance 97–99, Accessibility 100, Best Practices 96 (`docs/lighthouse-*.json`). Not tested on a real phone. |
| **Government Registries** | *SIMULATED* | Offline synthetic databases (`gstin_registry.json`, `udyam_registry.json`) containing fictional enterprise records. |
| **Smart KYC Documents** | *SIMULATED* | 12 synthetic specimen applicants (`K01` to `K12`) with fictional certificates, signatory IDs, and address proofs (`src/server/specimens/`). |
| **DigiLocker Fast-Track** | *SIMULATED* | Demonstrates instant verification from issuing government repository with zero manual upload. |
| **UPI Autopay Mandate** | *SIMULATED* | Interactive recurring mandate card with simulated VPA and bank selection (no real financial transactions). |
| **Live Tracker Timeline** | *SIMULATED* | Vertical milestone tracker with "Demo Speed" accelerator converting 5–8 calendar days into seconds. |

---

## 4. Tech Stack

- **Framework**: Next.js 15.5 (App Router, Server Actions, Server Components)
- **Runtime**: Node.js 20+ (Strict TypeScript 5)
- **Styling**: Tailwind CSS v4, Lucide React
- **Cryptography**: `jose` (HS256 stateless tokens), Node.js `crypto`
- **Validation**: Zod on API inputs and responses and on the AI's structured extraction; the AI's explanation text is checked by `src/server/explanationGuard.ts` instead
- **AI Engine**: `@google/genai` (default `gemini-3.8-flash`) with deterministic template fallback
- **Testing**: Vitest (414 tests in 43 files on 2026-11-25), Playwright E2E at 390×844, 360×800 and 1280×800 (counts in `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` §1), `@axe-core/playwright` (automated accessibility on some pages)

---

## 5. Project Directory Structure

```
accel-sathi/
├── docs/                     # Documentation & Compliance Reports
│   ├── DEPLOY.md             # Click-by-click beginner Vercel deployment guide
│   ├── SECURITY.md           # Security architecture & control matrix
│   ├── PRIVACY_NOTE.md       # DPDP 2023 plain-language privacy notice
│   ├── KYC_FINDINGS.md       # Audit of 12 synthetic specimen KYC applicants
│   ├── I18N_REVIEW.md        # Comprehensive Hindi/Punjabi translation catalog
│   └── QUALITY_GATE_REPORT.md# Playwright 5-viewport & Lighthouse audit report
├── e2e/                      # Playwright end-to-end test suite
├── public/                   # Static PWA icons, favicon, and manifest assets
├── scripts/                  # Offline data compilers & security attack test
│   ├── build-data.ts         # Compiles synthetic CSVs to committed JSON
│   ├── build-aggregates.ts   # Produces privacy-preserving funnel metrics
│   ├── build-specimens.ts    # Prepares specimen document assets
│   ├── generate-icons.ts     # Generates PWA PNG icons
│   └── test-deliberately-hostile.ts # Hostile attack suite (rate limit, injection)
├── src/
│   ├── app/                  # Next.js App Router routes & endpoints
│   │   ├── api/              # Secure API route handlers (server-only)
│   │   ├── console/          # Agent Operations Console
│   │   ├── impact/           # Funnel impact & drop-off analytics
│   │   ├── journey/          # 5-Step Customer Onboarding Journey
│   │   ├── trust/            # Zero-storage DPDP 2023 architecture page
│   │   └── whatsapp/         # WhatsApp dual-channel conversational interface
│   ├── components/           # Reusable UI widgets & journey step components
│   ├── domain/               # Pure TypeScript business rules (no I/O, no framework)
│   │   ├── bundle.ts         # Telecom bundle calculation engine
│   │   ├── catalogue.ts      # Product catalogue parsing & schema
│   │   ├── eligibility.ts    # Rule-based business eligibility evaluator
│   │   ├── flow.ts           # Journey state machine
│   │   ├── gstin.ts          # GSTIN regex, Luhn checksum & typo suggestion
│   │   ├── kyc.ts            # Specimen evaluation & discrepancy engine
│   │   ├── quote.ts          # Quote receipt & discount calculator
│   │   ├── tracker.ts        # Installation milestone timeline calculator
│   │   └── udyam.ts          # Udyam validation & masking
│   └── server/               # Server-only layer (data loaders, AI, token signing)
└── tests/                    # Vitest unit, domain, and security tests
```

---

## 6. Getting Started Locally

### 1. Prerequisites
- Node.js 20+
- npm 10+

### 2. Installation
```powershell
# Clone the repository
git clone https://github.com/YOUR_USERNAME/accel-sathi.git
cd accel-sathi

# Install dependencies
npm install

# Setup environment variables
cp .env.example .env.local
```

### 3. Configure Environment Variables
Open `.env.local` and set a secure 32+ character string for `TOKEN_SECRET`:
```env
TOKEN_SECRET=demo-secret-key-at-least-32-chars-long-for-jwt-signing
DEMO_TODAY=2026-07-15
NEXT_PUBLIC_DEMO_MODE=true
# Optional: GEMINI_API_KEY=AIzaSy... (leave blank to run in offline template mode)
```

### 4. Build Offline Data (If Modifying Raw Synthetic Data)
```powershell
npm run data:build
npm run build:aggregates
```

### 5. Start Development Server
```powershell
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 7. Running Quality Gates & Test Suites

```powershell
# 1. Typecheck and Lint
npm run typecheck
npm run lint

# 2. Vitest suite (unit, domain and security tests)
npm test

# 3. Deliberately Hostile Security Audit (Rate limiting, 20 KB payload, injections)
npm run test:hostile

# 4. Playwright E2E 5-Device Matrix (iPhone SE, Pixel 7, iPad, Desktop, 360x800)
npx playwright test
```

---

## 8. Deployment to Vercel

Accel Sathi is pre-configured for zero-friction serverless deployment on Vercel:
- Full step-by-step instructions: see [docs/DEPLOY.md](docs/DEPLOY.md).
- Automated tracing ensures synthetic JSON databases and specimen document assets are bundled with serverless functions without requiring raw data at runtime.

---

## 9. License & Integrity Note

- **Author**: Created for the **Airtel SYNC \| YTL Hackathon 2026** (Track A: *Project Udyam Digital*).
- **Clean-Room Engineering**: All application and domain code is original work. **Zero code was copied from GPL projects** (e.g. ERPNext, India Compliance). Regulatory algorithms (such as the GSTIN Modulo 36 checksum) were implemented strictly from public government specifications.
- **License**: MIT License. All demonstration enterprise and applicant data is strictly synthetic.
