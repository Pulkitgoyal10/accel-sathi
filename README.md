# Accel Sathi (एक्सेल साथी)

> **Airtel SYNC \| YTL Hackathon 2026 · Track A: "Project Udyam Digital"**  
> A mobile-first, Hindi-first, GSTIN-optional digital journey for Bharat's 63 million small businesses to discover transparent telecom bundles, complete business KYC, and track installation in one sitting.

[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue.svg)](https://www.typescriptlang.org/)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-black.svg)](https://nextjs.org/)
[![Playwright](https://img.shields.io/badge/Playwright-40%2F40%20Passed-green.svg)](https://playwright.dev/)
[![A11y](https://img.shields.io/badge/WCAG-AA%20Compliant-success.svg)](https://www.w3.org/WAI/WCAG2AA-Conformance)
[![Security](https://img.shields.io/badge/DPDP%202023-Zero--Storage-blueviolet.svg)](docs/PRIVACY_NOTE.md)

---

## 1. What is Accel Sathi?

Today, over 80% of Indian micro-enterprises operate without a formal GSTIN, and the median enterprise telecom onboarding journey suffers from multi-day quoting delays, physical paper chasing, and opaque pricing.

**Accel Sathi** transforms enterprise telecom onboarding with three core pillars:
1. **GSTIN-Optional Inclusion**: 15 out of 25 enterprise connectivity and software products require zero GST registration—allowing small shops, clinics, and service providers to onboard immediately.
2. **One Transparent Price**: No hidden installation surcharges or surprise billing. Transparent monthly receipts with itemized product breakdowns and optional 10% annual billing savings.
3. **Smart KYC & Live Tracking**: Self-serve document verification against official registry criteria in under 10 minutes, backed by an animated live milestone tracker.

---

## 2. Core Architecture Principle: "Explain, Decide, Forget"

```mermaid
flowchart LR
    A["User Input (Text / Voice / Specimen)"] --> B["EXPLAIN (LLM / Gemini 2.0)"]
    B -->|"Structured Object (No Prices / Rules)"| C["DECIDE (Pure TypeScript Domain)"]
    C -->|"Determined Bundle & Quote"| D["FORGET (Zero-Storage Server)"]
    D -->|"Stateless Signed HMAC Tokens"| E["Client Tab (Browser Session Only)"]
```

1. **Explain**: Generative AI (`@google/genai` Gemini 2.0 Flash) is strictly an explainer and parser. It converts messy user natural language into schema-validated JSON and provides conversational explanations in English, Hindi, and Punjabi. **The LLM never sets prices, eligibility, or KYC outcomes and has no tool-calling privileges.**
2. **Decide**: 100% deterministic pure TypeScript domain logic in `src/domain/` with zero I/O and zero framework dependencies. Identical inputs yield identical outputs, accompanied by transparent rule IDs and plain-language justifications.
3. **Forget**: Zero personal data stored on the server. No customer database, no user accounts, and no saved documents or chats. State lives exclusively in the user's browser session. Authorized transactions rely on short-lived, cryptographically signed HMAC tokens (`consentToken`, `orderToken`).

---

## 3. Real vs. Simulated Components

To ensure complete transparency during hackathon evaluation, all synthetic elements are clearly tagged in the UI with a `Simulated` pill:

| System Component | Nature | Description |
|:---|:---:|:---|
| **Domain Pricing Engine** | **REAL** | Pure TypeScript bundle builder, volume tier discount calculator, and setup fee logic (`src/domain/`). |
| **GSTIN Checksum & Near-Match** | **REAL** | Full Modulo 36 Luhn-variant checksum algorithm and single-character typo suggestion engine (`src/domain/gstin.ts`). |
| **DPDP Token Cryptography** | **REAL** | HS256 JWT tokens with 2-hour expiration, cryptographic nonces, and tamper-proof claim verification using `jose`. |
| **Security Hardening** | **REAL** | CSP with dynamic nonces, PII scrubber (Indian phones, PAN, GSTIN, Aadhaar runs), 10 KB body ceiling, and rate limiting with SHA-256 salted keys. |
| **Accessibility & Performance** | **REAL** | 100% WCAG AA compliant contrast, 44px tap targets, 0 horizontal scroll, and mobile Lighthouse scores of 97+ Performance, 100 Accessibility, 96 Best Practices. |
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
- **Validation**: Zod (100% of API inputs and outputs strictly parsed)
- **AI Engine**: `@google/genai` (Gemini 2.0 Flash) with deterministic template fallback
- **Testing**: Vitest (159 unit & domain tests), Playwright (40 e2e cross-device tests), `@axe-core/playwright` (automated accessibility)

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

# 2. Vitest Suite (159 unit, domain, and security tests)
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
