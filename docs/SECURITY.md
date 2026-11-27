# Accel Sathi — Security Controls & Self-Review

**Project:** Accel Sathi · Airtel SYNC | YTL Hackathon 2026 (Track A &ldquo;Project Udyam Digital&rdquo;)  
**Status:** Self-review backed by automated tests. This is **not** an independent audit or a certification, and it does not claim that no vulnerabilities remain.  
**Last re-verified:** 2026-11-25 (task R-final, local build; production not re-checked for this round). The app's fixed demo "today" (`DEMO_TODAY` = 2026-07-15) is a test date, not an audit date.  
**Round 2 internal red-team** (`docs/audit/JUDGE_SCORECARD.md` §4, localhost): one critical finding (R-1 order price tampering) and two high (R-2 free text in signed tokens, R-3 lookup timing oracle), plus medium/low findings. R-1, R-2 and R-3 are fixed on the Round 2 branches with regression tests (`tests/security/orderIntegrity.test.ts`, `tests/security/lookupTiming.test.ts`, `tests/security/nearMatchGate.test.ts`); R-6 (one consent token can place several orders; ordering does not require a KYC result) is **open** and stated as a limitation in `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` §6.  
**Evidence:** `npm.cmd test` 414/414 passing (43 files) on 2026-11-25; status of record is `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` §1.  

---

## 0. v2 security pass (V12, 2026-11-27)

The v2 surfaces (accounts, databases, cart, checkout, mock payments, jobs, uploads, Ask Sathi, console) were
tested on a **local** build: see [audit/V2_SECURITY_AUDIT.md](audit/V2_SECURITY_AUDIT.md). No critical finding.
Two medium findings (query parameters in logs; unbounded upload without `Content-Length`) were fixed with tests in
`tests/security/v2/`. **One high finding is open by design:** in `OTP_MODE=demo` the sign-in code is shown to
whoever asks, so any demo account, and the reviewer role, can be opened. Use made-up data only.
"Tested" does not mean "secure". Not covered: production, the Vercel preview, real Redis, live-model jailbreaks,
denial of service, and an external penetration test.

> **Sections 1 to 3 below describe the Round 2 build (2026-11-25), before v2.** Where they say there is no
> database, no cookies, no analytics or no real uploads, that is **no longer true**: v2 added Postgres, MongoDB,
> session and cart cookies, consent-gated first-party events and in-memory document uploads.

---

## 1. Executive Summary

This document reports the end-to-end security posture of **Accel Sathi**. The project adheres strictly to the **&ldquo;Explain, Decide, Forget&rdquo;** architectural standard:
- **Explain:** Large language models are restricted to extracting structured intents and translating plain-language explanations. The AI has zero tools, cannot alter pricing or eligibility, and operates strictly on PII-scrubbed data.
- **Decide:** Pure, deterministic TypeScript domain logic in `src/domain/` governs all product eligibility, bundle dependency resolution, GSTIN checksums, and pricing calculations.
- **Forget:** The server stores zero personal records, maintains no customer database, and issues short-lived, cryptographically signed tokens (`jose HS256`) that live solely in the user's browser tab.

---

## 2. Checklist Verification & Evidence

### Item 1: Sensitive Files Excluded from Git (`smb_leads.csv`, `data/raw`, `source/`, `.env*`)
- **Requirement:** Raw lead datasets, extraction sources, and environment configuration files must never be tracked in git or committed in git history.
- **Verification Evidence:**
  ```powershell
  # Check tracked files:
  git ls-files | Select-String -Pattern "smb_leads", "data/raw", "source/", "\.env"
  # Output: .env.example (only dummy template tracked)

  # Check complete git log history:
  git log --all --full-history -- "**/smb_leads.csv" "data/raw/**" "source/**" "**/.env" "**/.env.local"
  # Output: (empty - zero commits touching sensitive files)
  ```
- **Automated Test:** `tests/security/security.test.ts` verifies this automatically on every test run.

---

### Item 2: Zero Secret Leaks in Client Bundles
- **Requirement:** `GEMINI_API_KEY`, `TOKEN_SECRET`, and `UPSTASH_*` tokens must never appear in `.next/static` client bundles or browser assets.
- **Verification Evidence:**
  ```powershell
  # Run automated secret scanner across .next bundles and git-tracked files:
  npm run check:secrets
  # Output: [check:secrets] PASS — no secrets detected in bundles or git-tracked files.
  ```
- **Architecture Enforcement:** All server files importing credentials (`src/server/ai.ts`, etc.) start with `import "server-only";`, which causes Next.js build compilation to immediately fail if any server module is accidentally imported into a client component. The `GEMINI_API_KEY` is strictly server-side and never prefixed with `NEXT_PUBLIC_`.
- **Voice input:** Voice uses the browser's Web Speech API (`SpeechRecognition`), with the microphone limited by `Permissions-Policy: microphone=(self)`. Speech is processed by the browser's speech service; we never receive or store it. Only the resulting text is sent to `/api/advisor`, where it goes through the same PII scrubber as typed text before any AI call.

---

### Item 3: Content Security Policy (CSP), Self-Hosted Fonts & Zero Analytics
- **Requirement:** CSP must enforce cryptographic nonces, disallow `'unsafe-inline'` for scripts, block third-party origins, self-host typography, and include zero tracking pixels or analytics.
- **Implementation in `src/middleware.ts`:**
  ```typescript
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const cspHeader = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
  ```
- **Typography:** Inter, Noto Sans Devanagari, and Noto Sans Gurmukhi are downloaded and bundled at build time via `next/font/google`. Zero runtime requests to `fonts.googleapis.com` or `fonts.gstatic.com`.
- **Analytics:** 0 third-party trackers, 0 cookies, 0 tracking pixels.

---

### Item 4: API Route Hardening
- **Requirement:** Every API route must enforce Zod input validation, a 10 KB request body limit, JSON-only content-type, rate limiting, `Cache-Control: no-store`, uniform errors, and zero stack traces.
- **Audit Findings Across All 11 Routes:**
  1. `/api/advisor`: Validated via `validateRequest`, `AdvisorRequestSchema`, 10 KB limit, rate limit (`ai`: 20/min), `NO_STORE_HEADERS`.
  2. `/api/consent`: Validated via `validateRequest`, `ConsentSchema`, explicit checkbox check, rate limit (`writes`: 30/min), `NO_STORE_HEADERS`.
  3. `/api/handoff`: Validated via `validateRequest`, `HandoffSchema`, 10 KB limit, rate limit (`writes`), `NO_STORE_HEADERS`.
  4. `/api/health`: Rate limited (`writes`), returns `NO_STORE_HEADERS`.
  5. `/api/kyc/evaluate`: Hardened in P10 with `validateRequest`, 10 KB limit, JSON-only check, rate limit (`writes`), `NO_STORE_HEADERS`.
  6. `/api/lookup/gstin`: Validated via `validateRequest`, 10 KB limit, rate limit (`lookups`: 10/min), uniform 50ms timing padding, `NO_STORE_HEADERS`.
  7. `/api/lookup/udyam`: Validated via `validateRequest`, 10 KB limit, rate limit (`lookups`: 10/min), uniform timing padding, `NO_STORE_HEADERS`.
  8. `/api/order`: Validated via `validateRequest`, 10 KB limit, verifies active consent token, rate limit (`writes`), `NO_STORE_HEADERS`.
  9. `/api/quote`: Validated via `validateRequest`, 10 KB limit, rate limit (`writes`), `NO_STORE_HEADERS`.
  10. `/api/specimen/[id]/[doc]`: Rate limited (`lookups`), strict whitelist check (`K01` to `K12`), path traversal guards, `NO_STORE_HEADERS`.
  11. `/api/tracker`: Zod query validation (`TrackerQuerySchema`), order token verification, rate limit (`writes`), `NO_STORE_HEADERS`.
- **Automated Tests:** `tests/security/security.test.ts` asserts that oversized payloads (> 10 KB) return HTTP 413, non-JSON bodies return HTTP 415, and all responses carry `Cache-Control: no-store`.

---

### Item 5: Specimen Exclusivity & Path Traversal Immunity
- **Requirement:** Specimen endpoint must only serve applicants K01 to K12, reject traversal (`../`, encoded, double-encoded, null bytes), and registries must expose zero listing/search endpoints.
- **Implementation in `src/app/api/specimen/[id]/[doc]/route.ts`:**
  - Multi-pass URL decoding (`fullyDecode`) unwinds multi-level encodings (`%2e%2e`, `%252e%252e`).
  - Regex traversal filter `[\/\\\.%0]` rejects path separators and null bytes.
  - Whitelist: `VALID_APPLICANTS = Set(["K01", ..., "K12"])` and `VALID_DOC_TYPES = Set(["gst_certificate", "udyam_certificate", "signatory_id", "address_proof"])`.
  - Absolute path check: `filePath.startsWith(specimensDir + path.sep)`.
- **Registry Exclusivity:** `src/server/data.ts` exports only exact ID getters (`getGstinRecord`, `getUdyamRecord`, `getProductById`). No `list`, `search`, or bulk export functions exist.

---

### Item 6: AI Resilience & PII Scrubbing
- **Requirement:** Scrubber must redact all PII; prompt injections must fail; model has no tools; output is schema-validated; daily cap enforced; missing key falls back gracefully.
- **Scrubber Coverage (`src/server/scrubber.ts`):**
  - Indian 10-digit mobile numbers with or without `+91`, `0`, spaces, or hyphens.
  - Devanagari numerals (०१२३४५६७८९).
  - Indian PAN format (`[A-Z]{5}[0-9]{4}[A-Z]`).
  - GSTIN format (`[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]`).
  - Udyam registration numbers (`UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}`).
  - Aadhaar-like 12-digit numbers and any sequence of 9+ contiguous digits.
  - Email addresses.
- **AI Constraints:**
  - Gemini API invoked with `tools: []` (zero tool calls or function execution capabilities).
  - Hard character input limit: 500 characters after scrubbing.
  - Output token limit: 400 tokens; execution timeout: 8 seconds.
  - Prompt injection: the system prompt treats user text as untrusted `USER DATA`, and prices come only from the TypeScript domain layer, so an injection cannot move a price (live check: `/break-it` attack A3). The AI-written explanation passes `checkExplanation()` (`src/server/explanationGuard.ts`): a rupee amount the rules did not compute, or a "free", "instant", "guarantee" or "I chose" claim, falls back to the template.
  - Fallback mechanisms: If `GEMINI_API_KEY` is missing, invalid, timed out, or exceeds the daily cap, the advisor seamlessly serves rule-based template explanations.

---

### Item 7: XSS & `dangerouslySetInnerHTML` Audit
- **Requirement:** Zero occurrences of `dangerouslySetInnerHTML`. AI text rendered as plain text.
- **Verification Evidence:**
  ```powershell
  # Search whole src/ directory:
  Get-ChildItem -Recurse src -Include *.ts,*.tsx | Select-String -Pattern "dangerouslySetInnerHTML"
  # Output: (empty - zero occurrences)
  ```
- **Automated Test:** `tests/security/security.test.ts` scans all `.ts` and `.tsx` files in `src/` on every run and fails if `dangerouslySetInnerHTML` is introduced.

---

### Item 8 & 9: Storage, Cookies, CORS & HTTP Methods
- **Cookies:** Zero cookies are set by any page or API route (`Set-Cookie` header is always null).
- **Web Storage:** `localStorage` is completely prohibited. `sessionStorage` holds only active session keys (`accel_sathi_state`, `accel_sathi_consent_token`, `accel_sathi_order`, `accel_sathi_callbacks`) and is cleared upon tab closure or when tapping "Reset Journey".
- **CORS:** Enforced in `src/middleware.ts`. Inbound requests to `/api/*` carrying an external `Origin` header that does not match `host` are rejected with `HTTP 403 Forbidden (CORS_FORBIDDEN)`.
- **Methods:** API routes export only their allowed HTTP verbs (`POST` or `GET`). Next.js automatically responds with `405 Method Not Allowed` for any non-exported method.

---

### Item 10: Dependency Vulnerabilities & Lockfile
- **Audit Command:** `npm audit --audit-level=high`
- **Result (2026-11-25, after `npm ci`):** exit code 0 at `--audit-level=high` (no high or critical advisories). 11 moderate advisories remain in development tooling (the `@typescript-eslint` chain); they are not fixed here.
- **Overrides Implemented in `package.json`:**
  - `tinypool: ^2.1.2` (patches critical GHSA-5gmw-xhrv-c9v3 and GHSA-85c8-ppgw-ccpr).
  - `postcss: ^8.5.23` (patches high GHSA-qx2v-qp2m-jg93).
  - `adm-zip: ^0.6.1` (patches high GHSA-xcpc-8h2w-3j85).
  - `zod: ^4.6.7` (patches high GHSA-mrhx-c7xc-m3w5).
- **Lockfile:** `package-lock.json` is committed and synchronized.

---

### Item 11: Continuous Integration (`.github/workflows/ci.yml`)
- Automates:
  1. `actions/checkout@v4` with `fetch-depth: 0`.
  2. `gitleaks/gitleaks-action@v2` secret scanning across commit history.
  3. `actions/setup-node@v4` with Node 20.x and npm caching.
  4. `npm ci` for clean reproducible installs.
  5. `npm audit --audit-level=high` to fail CI on any high or critical advisory.
  6. `npm run lint` for ESLint rules.
  7. `npm run typecheck` for strict TypeScript checking.
  8. `npm test` for the Vitest suite (414 tests in 43 files on 2026-11-25).
  9. `npm run build` for the optimized production Next.js build.

---

### Item 12: Automated Security Test Suite
- Implemented in `tests/security/security.test.ts`.
- Automates 17 security test cases verifying:
  - Git repository cleanliness & history.
  - 10 KB body limit enforcement.
  - JSON-only media type enforcement (415).
  - Uniform error formats without stack traces.
  - Specimen path traversal (`../`, `%2e%2e`, `%252e%252e`, null bytes).
  - Whitelist-only applicant ID checks.
  - Zero `dangerouslySetInnerHTML` in codebase.
  - Nonce-based CSP headers & same-origin CORS.

---

## 3. Honest Disclosure of Remaining Risks

This is a hackathon prototype. The following constraints and open findings should be acknowledged honestly:

1. **Synthetic Registry Lookups (Demo Mode):**
   - GSTIN and Udyam lookups are performed against synthetic in-memory JSON maps (`src/server/data/gstin_registry.json` and `udyam_registry.json`).
   - *Production Path:* Replace local JSON maps with authenticated, private VPN links to GSTN / NIC APIs, retaining the exact same timing-safe envelope and exact-ID getter architecture.

2. **In-Memory Rate Limiter Fallback:**
   - When Upstash Redis environment variables (`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`) are not supplied, rate limiting falls back to an in-memory sliding window map.
   - In a multi-instance or serverless container environment without Upstash, in-memory limits are local to each container rather than globally shared.
   - *Production Path:* Provide Upstash Redis credentials or an internal Redis cluster in production.

3. **Specimen Applicants (K01 to K12):**
   - The Smart KYC workbench serves 12 pre-extracted specimen businesses with synthetic PDF/PNG documents. Real user document uploads are deliberately disabled to prevent accidental PII leakage during hackathon evaluation.
   - *Production Path:* In production, integrate an enterprise OCR pipeline with instant memory wiping after field extraction.

4. **Speech Recognition Browser Dependency:**
   - Step 2 speech input uses the browser's native Web Speech API (`SpeechRecognition`). Speech audio is processed by the user's browser/OS speech provider rather than reaching our server.
   - *Production Path:* If strict air-gapped audio processing is required, route audio through an on-premise Whisper or Conformer STT model.

5. **Open finding R-6: consent reuse and order without KYC:**
   - A consent token is valid for 2 hours and can authorise more than one order, and `/api/order` does not require a KYC result. Orders are synthetic and nothing personal is stored, but the gap is real.
   - *Production Path:* bind each order to a signed KYC result token (status not Failed) and a one-time consent `jti` held in the shared store.

6. **Production smoke for Round 2 is pending:** the Round 2 fixes are verified on a local build only until the branches are merged and deployed (see `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` §1).
