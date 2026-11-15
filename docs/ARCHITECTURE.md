# Accel Sathi — Architecture

> **Status**: Planning (pre-code). All schemas, routes and state transitions documented here are normative targets.
> Generated from data-file audit on 2026-11-15.

---

## 1. Source-file Audit

| File | Size | Status |
|------|------|--------|
| `source/6ae1873397bc1_digital__3_.zip` | 7.4 MB | Present — contains two inner ZIPs (see below). **Never commit or deploy.** |
| `source/Mighty Rabbits.pdf` | 196 KB | 7-slide deck — reference only |
| `source/Mighty Rabbits.pptx` | 404 KB | 7-slide deck — reference only |
| `source/_inspect/ytl_data/product_catalogue.csv` | 25 products | Extracted for audit only — drives `src/data/catalogue.json` |
| `source/_inspect/ytl_data/smb_leads.csv` | 5,000 rows | Offline aggregate source only — `data/raw/` (gitignored) |
| `source/_inspect/ytl_data/mock_gstin_registry.csv` | 3,534 rows | Server-only lookup — `src/server/registries/gstin.csv` |
| `source/_inspect/ytl_data/mock_udyam_registry.csv` | 2,723 rows | Server-only lookup — `src/server/registries/udyam.csv` |
| `source/_inspect/ytl_data/kyc_documents/` | 47 PNGs (K01–K12) | Specimen KYC docs — `src/server/kyc-specimens/` |

> **Key data facts (verified from raw files)**
> - Products: 25 total; **15 need no GSTIN**, 10 need GSTIN=Y
> - Segments: `micro` (Micro retail & services, n=2,709), `prof` (Professional offices, n=1,247), `multi` (Small multi-site businesses, n=755), `mfg` (Small manufacturers, n=289)
> - Conversion: 368 / 5,000 = **7.4%** lead-to-activate
> - GSTIN leads: **9.6%** activate; non-GSTIN leads: **2.0%** activate
> - Avg days lead→activation: **17.6 days**; avg follow-up calls by customer: **3.0**
> - Most common activated bundles: `P01+P07` family (Biz Fibre 100 + mobile lines)

---

## 2. Module Map

```
accel-sathi/
├── src/
│   ├── app/                        # Next.js App Router
│   │   ├── page.tsx                # / landing
│   │   ├── journey/
│   │   │   └── page.tsx            # /journey  (5-step wizard)
│   │   ├── whatsapp/
│   │   │   └── page.tsx            # /whatsapp  (chat-skin UI)
│   │   ├── impact/
│   │   │   └── page.tsx            # /impact   (funnel & stats, read-only)
│   │   ├── console/
│   │   │   └── page.tsx            # /console  (hand-off queue + synthetic leads)
│   │   ├── trust/
│   │   │   └── page.tsx            # /trust    (privacy & data-flow notice)
│   │   └── api/
│   │       ├── lookup/
│   │       │   ├── gstin/route.ts  # POST /api/lookup/gstin
│   │       │   └── udyam/route.ts  # POST /api/lookup/udyam
│   │       ├── advisor/
│   │       │   └── route.ts        # POST /api/advisor
│   │       ├── quote/
│   │       │   └── route.ts        # POST /api/quote
│   │       ├── kyc/
│   │       │   ├── ocr/route.ts    # POST /api/kyc/ocr
│   │       │   └── validate/route.ts # POST /api/kyc/validate
│   │       ├── order/
│   │       │   └── route.ts        # POST /api/order  (create signed token)
│   │       └── tracker/
│   │           └── route.ts        # GET  /api/tracker?token=...
│   │
│   ├── domain/                     # Pure TypeScript — no I/O, no DB, no HTTP
│   │   ├── gstin.ts                # Checksum validator + masker
│   │   ├── udyam.ts                # Format validator + masker
│   │   ├── catalogue.ts            # Load + parse product_catalogue.json; type-safe
│   │   ├── eligibility.ts          # Eligibility rules — driven entirely by catalogue fields
│   │   ├── bundle.ts               # Bundle builder, dependency resolver
│   │   ├── quote.ts                # Price calculation, receipt line generator
│   │   ├── kyc.ts                  # KYC field checks, cross-checks, status assignment
│   │   ├── tracker.ts              # Order state timeline, install-day estimator
│   │   ├── flow.ts                 # Conversation state machine (shared by /journey & /whatsapp)
│   │   ├── pii.ts                  # PII scrubber for AI input
│   │   └── logSafe.ts              # Redacting logger
│   │
│   ├── server/                     # Server-only helpers (never imported from client)
│   │   ├── registries/
│   │   │   ├── gstin.ts            # Loads gstin.csv at startup, one-ID lookup only
│   │   │   └── udyam.ts            # Loads udyam.csv at startup, one-ID lookup only
│   │   ├── kyc-specimens/          # K01–K12 PNG files, served for OCR demo
│   │   ├── ai.ts                   # Gemini client wrapper (server env only)
│   │   ├── token.ts                # Signed, expiring order/consent tokens (no DB)
│   │   └── rateLimiter.ts          # In-memory rate limiter (IP + route)
│   │
│   ├── components/                 # React components
│   │   ├── ui/                     # Primitives: Button, Card, Pill, Input, Banner
│   │   ├── journey/                # Step components: GstinStep, AdvisorStep, QuoteStep, KycStep, TrackerStep
│   │   ├── whatsapp/               # Chat bubble skin
│   │   ├── impact/                 # Charts (no third-party analytics)
│   │   └── console/                # Hand-off queue rows, lead cards
│   │
│   ├── i18n/
│   │   ├── en.json
│   │   ├── hi.json
│   │   └── pa.json
│   │
│   └── types/
│       └── index.ts                # Shared TypeScript types
│
├── data/
│   └── raw/                        # Gitignored — smb_leads.csv lives here for local aggregates
│
├── scripts/
│   └── build-aggregates.ts         # Offline script: reads data/raw/smb_leads.csv → public/aggregates.json
│
├── docs/
│   ├── ARCHITECTURE.md             # This file
│   ├── PHASE_PLAN.md               # Phase plan P1–P13
│   └── I18N_REVIEW.md              # Hindi/Punjabi strings for human review
│
├── public/
│   └── aggregates.json             # Pre-built from smb_leads.csv; committed; no raw data
│
├── AGENTS.md
├── .env.example
├── .gitignore
├── next.config.ts
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

---

## 3. Data Flow Diagram

```mermaid
flowchart TD
    subgraph Browser["Browser (state in memory/URL hash only)"]
        UI["Journey UI / WhatsApp skin"]
        STATE["Tab-local state\n(no localStorage PII)"]
        UI <--> STATE
    end

    subgraph NextServer["Next.js Server (no DB)"]
        direction TB
        LOOKUP_G["POST /api/lookup/gstin"]
        LOOKUP_U["POST /api/lookup/udyam"]
        ADVISOR["POST /api/advisor"]
        QUOTE["POST /api/quote"]
        OCR["POST /api/kyc/ocr"]
        KYC_VAL["POST /api/kyc/validate"]
        ORDER["POST /api/order"]
        TRACKER["GET  /api/tracker"]

        REG_G["server/registries/gstin.ts\n(CSV in memory)"]
        REG_U["server/registries/udyam.ts\n(CSV in memory)"]
        AI["server/ai.ts\n(Gemini API)"]
        TOKEN["server/token.ts\n(sign/verify JWT-like)"]
        RATE["server/rateLimiter.ts"]

        DOMAIN["src/domain/*\n(pure TS rules)"]
    end

    subgraph External["External (simulated in demo)"]
        GEMINI["Gemini API\nGEMINI_MODEL env"]
        GSTIN_SIM["GSTIN Registry\n(mock CSV)"]
        UDYAM_SIM["Udyam Registry\n(mock CSV)"]
        WHATSAPP_SIM["WhatsApp\n(simulated)"]
        DIGILOCKER_SIM["DigiLocker\n(simulated)"]
        ESIGN_SIM["e-Sign\n(simulated)"]
        UPIPAY_SIM["UPI Autopay\n(simulated)"]
    end

    UI -->|"GSTIN string (Zod)"| LOOKUP_G
    LOOKUP_G --> RATE
    RATE --> REG_G
    REG_G -->|"trade_name, city, tier\n(masked GSTIN)"| UI

    UI -->|"Udyam number (Zod)"| LOOKUP_U
    LOOKUP_U --> REG_U
    REG_U --> UI

    UI -->|"scrubbed text ≤500 chars"| ADVISOR
    ADVISOR --> RATE
    ADVISOR --> AI
    AI -->|"JSON ≤400 tokens"| ADVISOR
    ADVISOR --> DOMAIN
    DOMAIN -->|"structured NeedSet"| UI

    UI -->|"NeedSet + products"| QUOTE
    QUOTE --> DOMAIN
    DOMAIN -->|"QuoteResult + ruleIds"| UI

    UI -->|"Doc image (base64)"| OCR
    OCR --> AI
    AI -->|"Extracted fields"| OCR
    OCR --> DOMAIN
    DOMAIN -->|"FieldCheck[]"| UI

    UI -->|"All KYC fields"| KYC_VAL
    KYC_VAL --> DOMAIN
    DOMAIN -->|"KycResult + status"| UI

    UI -->|"Quote + consent"| ORDER
    ORDER --> TOKEN
    TOKEN -->|"signed token (no PII stored)"| UI

    UI -->|"token"| TRACKER
    TRACKER --> TOKEN
    TOKEN --> DOMAIN
    DOMAIN -->|"TrackerState"| UI

    REG_G -.->|"mock data"| GSTIN_SIM
    REG_U -.->|"mock data"| UDYAM_SIM
    AI -.->|"real call"| GEMINI
    UI -.->|"UI label: Simulated"| WHATSAPP_SIM
    UI -.->|"UI label: Simulated"| DIGILOCKER_SIM
    UI -.->|"UI label: Simulated"| ESIGN_SIM
    UI -.->|"UI label: Simulated"| UPIPAY_SIM
```

---

## 4. API Routes — Zod Schemas

> All routes use `Content-Type: application/json`. All inputs and outputs are validated with Zod. Rate limiting applied server-side. No request bodies are logged.

### `POST /api/lookup/gstin`

```typescript
// Input
const GstinLookupInput = z.object({
  gstin: z.string().length(15).regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/),
});

// Output (identical shape for valid, invalid, unknown, blocked — timing normalised)
const GstinLookupOutput = z.object({
  found:        z.boolean(),
  status:       z.enum(["Active", "Inactive", "Suspended", "NotFound"]),
  gstinMasked:  z.string(),           // "27••••••••••••1Z9"
  tradeName:    z.string().optional(), // trade name only, never legal/proprietor
  city:         z.string().optional(),
  cityTier:     z.number().int().min(1).max(2).optional(),
  state:        z.string().optional(),
});
```

### `POST /api/lookup/udyam`

```typescript
const UdyamLookupInput = z.object({
  udyamNumber: z.string().regex(/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/),
});

const UdyamLookupOutput = z.object({
  found:            z.boolean(),
  udyamMasked:      z.string(),           // "UDYAM-KL-••-••••801"
  enterpriseName:   z.string().optional(),
  enterpriseType:   z.string().optional(),
  majorActivity:    z.string().optional(),
  state:            z.string().optional(),
  city:             z.string().optional(),
});
```

### `POST /api/advisor`

```typescript
const AdvisorInput = z.object({
  message:  z.string().max(500),          // pre-scrubbed of PII on client
  language: z.enum(["en", "hi", "pa"]),
  context:  z.object({                    // current journey context
    cityTier:        z.number().int().min(1).max(2).optional(),
    segment:         z.enum(["micro","prof","multi","mfg"]).optional(),
    hasGstin:        z.boolean().optional(),
    employeeCount:   z.number().int().optional(),
    numSites:        z.number().int().optional(),
    turnoverBand:    z.string().optional(),
    currentInternet: z.string().optional(),
  }).optional(),
});

const AdvisorOutput = z.object({
  reply:        z.string().max(600),       // natural-language response in requested language
  extractedFields: z.object({
    cityTier:        z.number().int().min(1).max(2).optional(),
    segment:         z.enum(["micro","prof","multi","mfg"]).optional(),
    hasGstin:        z.boolean().optional(),
    employeeCount:   z.number().int().optional(),
    numSites:        z.number().int().optional(),
    turnoverBand:    z.string().optional(),
    currentInternet: z.string().optional(),
    needsConnectivity: z.boolean().optional(),
    needsCommunication: z.boolean().optional(),
    needsCloud:      z.boolean().optional(),
    needsSecurity:   z.boolean().optional(),
    needsIoT:        z.boolean().optional(),
  }),
  isComplete:   z.boolean(),              // true when all 6 questions answered
  templateUsed: z.boolean(),              // true if Gemini failed; template response used
});
```

### `POST /api/quote`

```typescript
const QuoteInput = z.object({
  needSet: z.object({
    cityTier:          z.number().int().min(1).max(2),
    segment:           z.enum(["micro","prof","multi","mfg"]),
    hasGstin:          z.boolean(),
    employeeCount:     z.number().int().min(1),
    numSites:          z.number().int().min(1),
    needsConnectivity: z.boolean(),
    needsCommunication:z.boolean(),
    needsCloud:        z.boolean(),
    needsSecurity:     z.boolean(),
    needsIoT:          z.boolean(),
  }),
  language: z.enum(["en", "hi", "pa"]),
});

const QuoteLineItem = z.object({
  productId:   z.string(),
  productName: z.string(),
  unit:        z.string(),
  priceInr:    z.number(),
  quantity:    z.number().int(),
  ruleIds:     z.array(z.string()),       // e.g. ["R-SEG-MICRO", "R-TIER-2"]
  reason:      z.string(),                // plain-language reason in requested language
});

const HeldBack = z.object({
  productId:   z.string(),
  productName: z.string(),
  ruleIds:     z.array(z.string()),
  reason:      z.string(),
});

const QuoteOutput = z.object({
  bundleId:        z.string(),            // deterministic hash of inputs
  items:           z.array(QuoteLineItem),
  heldBack:        z.array(HeldBack),
  monthlyTotalInr: z.number(),
  setupFeeInr:     z.number(),
  minContractMonths: z.number().int(),
  yearlyOptionInr: z.number().optional(), // 10% discount if paid annually
  validUntilIso:   z.string(),            // ISO date, 48 hrs from now
});
```

### `POST /api/kyc/ocr`

```typescript
const OcrInput = z.object({
  docType:    z.enum(["gst_certificate", "udyam_certificate", "signatory_id", "address_proof"]),
  imageB64:   z.string().max(2_000_000), // base64, server validates mime via magic bytes
  specimenId: z.string().regex(/^K\d{2}$/).optional(), // demo: use a pre-loaded specimen
});

const OcrOutput = z.object({
  docType:        z.enum(["gst_certificate", "udyam_certificate", "signatory_id", "address_proof"]),
  extractedFields: z.record(z.string(), z.string()),  // key→value pairs from document
  confidence:     z.number().min(0).max(1),
  templateUsed:   z.boolean(),
});
```

### `POST /api/kyc/validate`

```typescript
const KycInput = z.object({
  bundleId:  z.string(),
  consentTs: z.string(),             // ISO datetime — consent timestamp
  documents: z.object({
    gstCertificate:   z.object({ extractedFields: z.record(z.string(), z.string()) }).optional(),
    udyamCertificate: z.object({ extractedFields: z.record(z.string(), z.string()) }).optional(),
    signatoryId:      z.object({ extractedFields: z.record(z.string(), z.string()) }).optional(),
    addressProof:     z.object({ extractedFields: z.record(z.string(), z.string()) }).optional(),
  }),
  declaredGstin:  z.string().optional(),
  declaredUdyam:  z.string().optional(),
});

const KycFieldCheck = z.object({
  field:   z.string(),
  status:  z.enum(["Valid", "Incomplete", "NeedsConfirmation", "Failed", "HumanReview"]),
  ruleId:  z.string(),
  message: z.string(),
});

const KycOutput = z.object({
  overallStatus: z.enum(["Valid", "Incomplete", "NeedsConfirmation", "Failed", "HumanReview"]),
  checks:        z.array(KycFieldCheck),
  routedToHuman: z.boolean(),
  ruleIds:       z.array(z.string()),
});
```

### `POST /api/order`

```typescript
const OrderInput = z.object({
  bundleId:  z.string(),
  kycStatus: z.enum(["Valid", "NeedsConfirmation"]),
  consentTs: z.string(),            // must be present before order is created
  language:  z.enum(["en","hi","pa"]),
});

const OrderOutput = z.object({
  orderId:        z.string(),       // e.g. "ORD-2026-XXXXX"
  orderToken:     z.string(),       // signed, expiring token (contains orderId + bundleId, no PII)
  estimatedActivationDate: z.string(), // ISO date
  trackerUrl:     z.string(),
});
```

### `GET /api/tracker?token=<orderToken>`

```typescript
// No body input; token validated from query param

const TrackerStage = z.object({
  stage:       z.enum(["OrderPlaced","DocsVerified","InstallBooked","LineInstalled","LiveActive"]),
  status:      z.enum(["Completed","InProgress","Pending"]),
  label:       z.string(),
  estimatedAt: z.string().optional(),
  completedAt: z.string().optional(),
  ruleId:      z.string(),
});

const TrackerOutput = z.object({
  orderId:    z.string(),
  stages:     z.array(TrackerStage),
  currentStage: z.enum(["OrderPlaced","DocsVerified","InstallBooked","LineInstalled","LiveActive"]),
  messages:   z.array(z.object({           // simulated WhatsApp updates
    sentAt:   z.string(),
    text:     z.string(),
    language: z.enum(["en","hi","pa"]),
    simulated: z.literal(true),
  })),
  callbackAvailable: z.boolean(),
  estimatedActivationDate: z.string(),
});
```

---

## 5. Conversation State Machine

Used by both `/journey` (5-step wizard) and `/whatsapp` (chat-skin). Lives in `src/domain/flow.ts`.

```mermaid
stateDiagram-v2
    [*] --> LANDING

    LANDING --> STEP1_GSTIN : user starts journey

    STEP1_GSTIN --> STEP1_SKIP : "I don't have a GSTIN"
    STEP1_GSTIN --> STEP1_GSTIN_LOOKUP : user submits GSTIN
    STEP1_GSTIN_LOOKUP --> STEP1_GSTIN_FOUND : registry hit (Active)
    STEP1_GSTIN_LOOKUP --> STEP1_GSTIN_INACTIVE : registry hit (Inactive/Suspended)
    STEP1_GSTIN_LOOKUP --> STEP1_GSTIN_NOT_FOUND : registry miss
    STEP1_GSTIN_FOUND --> STEP2_ADVISOR
    STEP1_SKIP --> STEP2_ADVISOR
    STEP1_GSTIN_NOT_FOUND --> STEP2_ADVISOR : user continues without GSTIN
    STEP1_GSTIN_INACTIVE --> STEP2_ADVISOR : user continues with warning

    STEP2_ADVISOR --> STEP2_ADVISOR : AI turn (Q1→Q6; partial answers loop)
    STEP2_ADVISOR --> STEP3_QUOTE : all 6 fields extracted (isComplete=true)
    STEP2_ADVISOR --> HUMAN_HANDOFF : user requests agent at any point

    STEP3_QUOTE --> STEP3_RECEIPT : quote computed, Sathi Receipt shown
    STEP3_RECEIPT --> STEP4_KYC_CONSENT : user accepts quote
    STEP3_RECEIPT --> STEP2_ADVISOR : user asks to change requirements
    STEP3_RECEIPT --> HUMAN_HANDOFF : user requests agent

    STEP4_KYC_CONSENT --> STEP4_KYC_DOCS : user gives DPDP consent
    STEP4_KYC_CONSENT --> ABANDONED : user declines consent

    STEP4_KYC_DOCS --> STEP4_KYC_VALIDATING : all required docs uploaded
    STEP4_KYC_VALIDATING --> STEP4_KYC_VALID : overallStatus = Valid
    STEP4_KYC_VALIDATING --> STEP4_KYC_REVIEW : overallStatus = NeedsConfirmation
    STEP4_KYC_VALIDATING --> HUMAN_HANDOFF : overallStatus = HumanReview
    STEP4_KYC_VALIDATING --> STEP4_KYC_DOCS : overallStatus = Incomplete (re-upload)
    STEP4_KYC_VALIDATING --> STEP4_KYC_FAILED : overallStatus = Failed

    STEP4_KYC_VALID --> STEP5_ORDER_PLACED : order token created
    STEP4_KYC_REVIEW --> STEP5_ORDER_PLACED : user confirms mismatch details

    STEP5_ORDER_PLACED --> STEP5_TRACKING : token validated
    STEP5_TRACKING --> STEP5_TRACKING : simulated timer ticks

    HUMAN_HANDOFF --> [*] : agent picks up (console)
    ABANDONED --> [*]
    STEP4_KYC_FAILED --> HUMAN_HANDOFF
```

**State data payload** carried through transitions (never stored server-side; lives in browser memory):

| Field | Type | Set at |
|-------|------|--------|
| `sessionId` | `string` (random, no PII) | LANDING |
| `language` | `"en"\|"hi"\|"pa"` | LANDING |
| `gstinMasked` | `string\|null` | STEP1 |
| `cityTier` | `1\|2\|null` | STEP1 |
| `needSet` | `NeedSet` | STEP2 |
| `quoteResult` | `QuoteOutput` | STEP3 |
| `consentTimestamp` | `string` | STEP4 |
| `kycResult` | `KycOutput` | STEP4 |
| `orderToken` | `string` | STEP5 |

---

## 6. Real vs Simulated

| Feature | Real | Simulated (labelled on screen) |
|---------|------|-------------------------------|
| GSTIN format checksum | ✅ Real TS validation | — |
| GSTIN registry lookup | — | ✅ mock_gstin_registry.csv |
| Udyam format check | ✅ Real TS validation | — |
| Udyam registry lookup | — | ✅ mock_udyam_registry.csv |
| AI advisor (Gemini) | ✅ Real API call (server) | Falls back to template if API fails |
| PII scrubber | ✅ Real regex pipeline | — |
| OCR document reading | — | ✅ Gemini on specimen images |
| DigiLocker fetch | — | ✅ Simulated |
| OTP verification | — | ✅ Simulated |
| e-Sign | — | ✅ Simulated |
| UPI Autopay setup | — | ✅ Simulated |
| Order token signing | ✅ Real HMAC/JWT (server) | — |
| Installation tracker | — | ✅ Simulated timer |
| WhatsApp status messages | — | ✅ Simulated |
| Human callback SLA | — | ✅ Simulated "within 2 hrs" |
| Eligibility/bundle rules | ✅ Pure TS from catalogue | — |
| Quote pricing | ✅ Real range from catalogue | No external price feed |
| Funnel/impact numbers | ✅ From scripts/build-aggregates.ts | — |

---

## 7. Environment Variables

All secrets live in server env vars only. Nothing secret is ever bundled to the client.

```env
# .env.example  (commit this; never commit .env or .env.local)

# --- Required ---
GEMINI_API_KEY=          # Gemini API key — server only
GEMINI_MODEL=gemini-2.0-flash-001   # or gemini-1.5-pro-001

# --- Optional / Demo ---
DEMO_TODAY=2026-07-15    # "today" for all date-based KYC checks
ORDER_TOKEN_SECRET=      # Secret for signing order tokens (min 32 chars)
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_ADVISOR=10   # requests per window per IP
RATE_LIMIT_MAX_LOOKUP=20

# --- Next.js ---
NEXT_PUBLIC_APP_URL=     # e.g. https://accel-sathi.vercel.app
                         # Only non-secret, non-PII values may use NEXT_PUBLIC_ prefix
```

> **Never put** `GEMINI_API_KEY`, `ORDER_TOKEN_SECRET`, or any registry path in a `NEXT_PUBLIC_` variable.
