# Accel Sathi — Phase Plan P1–P13

> **Rule**: One phase at a time. Do not start the next phase until the human says "go".
> Each phase ends with: typecheck (`tsc --noEmit`), lint (`eslint`), tests (`vitest run`), and a Git commit.

---

## Overview

```mermaid
flowchart LR
    P1["P1\nData audit"] --> P2["P2\nScaffold +\nDesign system"]
    P2 --> P3["P3\nDomain engine\n+ tests"]
    P3 --> P4["P4\nLookup API\ntokens, rate limit"]
    P4 --> P5["P5\nAI advisor\nscrubber, i18n"]
    P5 --> P6["P6\nJourney UI\n5 steps"]
    P6 --> P7["P7\nSmart KYC"]
    P7 --> P8["P8\nTracker +\nWhatsApp skin"]
    P8 --> P9["P9\nImpact, Console,\nTrust pages"]
    P9 --> P10["P10\nSecurity\nhardening"]
    P10 --> P11["P11\nTests +\nMobile QA"]
    P11 --> P12["P12\nDeploy prep"]
    P12 --> P13["P13\nPolish + demo"]
```

---

## P1 — Extract & Audit Data

**Goal**: Get catalogue and registries into version-controlled, gitignore-safe locations; run offline aggregate script.

**Tasks**:
1. Extract `source/` ZIPs → `src/server/registries/gstin.csv`, `src/server/registries/udyam.csv`, `src/server/kyc-specimens/K01–K12/` (server-only paths, never deployed as public assets).
2. Copy `product_catalogue.csv` → `src/data/catalogue.json` (typed, committed — no raw PII).
3. Copy `smb_leads.csv` → `data/raw/smb_leads.csv` (gitignored).
4. Write `scripts/build-aggregates.ts` — reads `data/raw/smb_leads.csv`, outputs `public/aggregates.json` with: funnel counts, segment breakdown, GSTIN vs non-GSTIN activation rates, top drop reasons, avg days, avg follow-up calls, avg acq cost.
5. Run `npx tsx scripts/build-aggregates.ts` and commit `public/aggregates.json`.
6. Create `docs/I18N_REVIEW.md` stub.

**Done when**:
- [ ] `src/data/catalogue.json` committed, 25 products, Zod-parseable
- [ ] `public/aggregates.json` committed, all numbers match the data-file audit in ARCHITECTURE.md
- [ ] `data/raw/` and `src/server/registries/*.csv` are in `.gitignore` and confirmed absent from `git ls-files`
- [ ] `tsc --noEmit` passes

---

## P2 — Scaffold & Design System

**Goal**: Working Next.js app with Sathi theme, fonts, i18n shell, and all empty pages.

**Tasks**:
1. `npx create-next-app@latest . --typescript --tailwind --app --eslint --src-dir` (or manual scaffold if project root already exists).
2. Configure Tailwind with Sathi tokens (colours, radii, font stacks).
3. Install and configure `next/font` for Inter, Noto Sans Devanagari, Noto Sans Gurmukhi. Zero external font requests.
4. Create i18n module: `src/i18n/{en,hi,pa}.json` + typed `useT()` hook; stub all keys.
5. Create all empty page files: `/`, `/journey`, `/whatsapp`, `/impact`, `/console`, `/trust`.
6. Create `Banner` component ("Demo with synthetic data…") — always visible, Sathi red.
7. Create primitive UI components: `Button`, `Card`, `Pill` (5 statuses), `Input`, `Spinner`, `EmptyState`, `ErrorState`.
8. Add `viewport` meta, `safe-area` CSS vars, `dvh` utility, `prefers-reduced-motion` variant.
9. Write a `tailwind.config.ts` test: render every Pill variant in a Vitest + `@testing-library/react` snapshot.
10. `next build` must succeed with zero TypeScript errors.

**Done when**:
- [ ] `npm run dev` starts; all 6 routes return 200
- [ ] Banner visible at every route on a 375 px viewport
- [ ] All 5 Pill statuses render with correct Sathi colours (snapshot tests pass)
- [ ] No horizontal scroll at 360 px (manual or Playwright check)
- [ ] Zero `any` in src (checked by ESLint `@typescript-eslint/no-explicit-any`)
- [ ] `git commit` clean

---

## P3 — Domain Engine + Tests

**Goal**: All pure-TS domain functions implemented and unit-tested. No HTTP, no DB, no AI.

**Tasks**:
1. `src/domain/gstin.ts` — 15-char checksum validator (using real Luhn-mod-36 for GSTIN), masker (first 2 + 9 bullets + last 4). Accept entity-type `X`.
2. `src/domain/udyam.ts` — format regex validator, masker.
3. `src/domain/pii.ts` — scrubber: redact phones, emails, PAN, GSTIN, Udyam, Aadhaar-like (12-digit runs), any 9+ digit run. Max output 500 chars.
4. `src/domain/logSafe.ts` — wraps `console` / logger; calls pii scrubber on all string args; never logs request bodies.
5. `src/domain/catalogue.ts` — `loadCatalogue()` reads `src/data/catalogue.json`, validates with Zod, returns typed `Product[]`. Singleton (cached at module load).
6. `src/domain/eligibility.ts` — `checkEligibility(product, needSet)` → `{eligible: boolean, ruleIds: string[], reason: string}`. All rules come from catalogue fields (city_tier, min_employees, min_sites, requires_gstin, requires_one_of). No hard-coded product lists.
7. `src/domain/bundle.ts` — `buildBundle(needSet, catalogue)` → sorted list of eligible products + held-back list. Resolves `requires_one_of` dependencies.
8. `src/domain/quote.ts` — `computeQuote(bundle, needSet)` → `QuoteResult` with itemised prices (use `price_min_inr_per_month` for demo), setup fees, total, 48-hr validity, yearly option (10% discount).
9. `src/domain/kyc.ts` — `validateKyc(input)` → `KycResult`. Rules: GSTIN checksum match, name within edit-distance-2 of registry, address proof ≤ 90 days old (vs `DEMO_TODAY`), Udyam cross-check if present.
10. `src/domain/tracker.ts` — `computeTrackerState(orderId, createdAt, typicalInstallDays)` → `TrackerOutput`. Deterministic from timestamp; no randomness.
11. `src/domain/flow.ts` — State machine: `FlowState` discriminated union, `transition(state, event)` pure function.
12. Write ≥ 2 tests per module. Edge cases: invalid GSTIN checksum, non-GSTIN user eligible for 15 products, address proof exactly 90 days old (valid) vs 91 days (failed), `requires_one_of` dependency missing.

**Done when**:
- [ ] `vitest run` passes all tests (≥ 22 test cases)
- [ ] `tsc --noEmit` clean
- [ ] All eligibility logic reads from catalogue; grep for hard-coded product names returns zero hits in `src/domain/`
- [ ] `git commit`

---

## P4 — Lookup API, Tokens, Consent, Rate Limit

**Goal**: `/api/lookup/gstin`, `/api/lookup/udyam`, `/api/order`, `/api/tracker` routes live and secured.

**Tasks**:
1. `src/server/registries/gstin.ts` — load `gstin.csv` at module init (Node `fs`, server-only). One-ID lookup. Constant-time response (pad with `setTimeout` to nearest 50 ms bucket) so valid vs invalid cannot be timed. Never expose list/search/export.
2. `src/server/registries/udyam.ts` — same pattern.
3. `POST /api/lookup/gstin` — Zod-validate input, call registry, return masked output. Log with `logSafe()`.
4. `POST /api/lookup/udyam` — same.
5. `src/server/token.ts` — `signToken(payload, ttlSeconds)` / `verifyToken(token)` using `jose` (HMAC-SHA256). Payload contains only `orderId`, `bundleId`, `createdAt`. No PII.
6. `POST /api/order` — Zod-validate, call `signToken`, return `OrderOutput`.
7. `GET /api/tracker` — verify token, call `domain/tracker.ts`, return `TrackerOutput`.
8. `src/server/rateLimiter.ts` — in-memory sliding window, keyed by IP+route. Limits from env vars.
9. Apply rate limiter as middleware to all API routes.
10. Write integration tests (using `next/jest` or Vitest + `msw`): lookup hit, lookup miss, invalid GSTIN format, rate limit 429, expired tracker token.

**Done when**:
- [ ] `curl -X POST /api/lookup/gstin -d '{"gstin":"03PJNXS4821G1ZB"}'` returns masked trade name
- [ ] Invalid GSTIN returns `{found:false, status:"NotFound"}` with same response shape in same timing class
- [ ] No list/export endpoint exists (grep `app/api/lookup` for `GET` returns zero hits)
- [ ] Rate limit returns 429 after configured threshold
- [ ] `tsc --noEmit` clean, tests pass, `git commit`

---

## P5 — AI Advisor, Scrubber, Templates, i18n

**Goal**: `/api/advisor` live with Gemini, PII scrubber active, template fallback working, all three languages.

**Tasks**:
1. `src/server/ai.ts` — `callGemini(systemPrompt, userMessage, maxTokens)`. Reads `GEMINI_MODEL` and `GEMINI_API_KEY` from env. Validates output with Zod. 400-token hard cap. Never called from client.
2. System prompt engineering: Gemini's role is **only** to extract structured fields from free text. It never decides eligibility, price, or KYC. Output is JSON matching `AdvisorOutput.extractedFields`.
3. `POST /api/advisor` — PII-scrub input, call Gemini, Zod-validate JSON response, merge extracted fields into session context, return `AdvisorOutput`. On AI failure → `templateUsed: true`, fill from template responses.
4. Template responses: pre-written Q1–Q6 prompts and their answers in en/hi/pa for the demo fallback.
5. Populate all i18n keys: `src/i18n/{en,hi,pa}.json`. Every key used in components must exist in all three files.
6. Update `docs/I18N_REVIEW.md` with all Hindi and Punjabi strings.
7. Test: mock Gemini returning valid JSON → response matches schema; mock Gemini throwing → template used, `templateUsed: true`.

**Done when**:
- [ ] `POST /api/advisor` with language `hi` returns Hindi `reply`
- [ ] `templateUsed: true` path works when `GEMINI_API_KEY` is unset
- [ ] No Gemini call contains PII (scrubber test: input with phone number → Gemini receives redacted string)
- [ ] All i18n keys present in all three locales (automated check script)
- [ ] `I18N_REVIEW.md` updated
- [ ] `tsc --noEmit` clean, tests pass, `git commit`

---

## P6 — Journey UI (5 Steps)

**Goal**: Full `/journey` five-step wizard, mobile-first, all three languages, demo-ready.

**Tasks**:
1. **Step 1 — GSTIN or skip**: Input with correct `inputmode`, real-time format hint, "I don't have a GSTIN" button. On submit: call `/api/lookup/gstin`, show trade name (masked GSTIN), city, tier. On skip: set `hasGstin=false` and continue.
2. **Step 2 — Advisor**: Six-turn conversation (city, segment, employees, sites, needs, spend). AI response shown as chat bubbles. Progress bar. Language switcher. "Talk to a person" button at all times.
3. **Step 3 — Quote + Sathi Receipt**: One monthly price (large, prominent). Setup fee. Contract term. Yearly option toggle. Receipt accordion: items included (with reason), items held back (with reason). "Accept and continue to KYC" CTA.
4. **Step 4 — Smart KYC**: Consent screen first (DPDP-aware wording); four document upload areas (GST certificate, Udyam certificate, signatory ID, address proof); per-field status pills after OCR; cross-check results; "Needs confirmation" inline resolution; "Human review" escalation path.
5. **Step 5 — Tracker**: Order timeline (5 stages, simulated). Simulated WhatsApp updates panel. Callback CTA. "Simulated" labels on timer and messages.
6. Sticky bottom CTA on mobile; safe-area padding; 44 px tap targets throughout; no horizontal scroll.
7. Language switcher persists selection across steps.
8. Write Playwright e2e: happy path en; happy path hi; non-GSTIN skip path.

**Done when**:
- [ ] Full happy path completes on a 390 px viewport without scroll issues
- [ ] All 5 steps load with loading/empty/error states
- [ ] Language switch at any step renders correct locale
- [ ] "Talk to a person" at any step routes to HUMAN_HANDOFF state
- [ ] Playwright happy-path tests pass
- [ ] `tsc --noEmit` clean, `git commit`

---

## P7 — Smart KYC (Deep)

**Goal**: KYC step fully wired: OCR, field validation, cross-checks, all statuses, human-review routing.

**Tasks**:
1. `POST /api/kyc/ocr` — Accept image (or `specimenId` for demo). Call Gemini for field extraction. Validate output. Return `OcrOutput`.
2. `POST /api/kyc/validate` — Run `domain/kyc.ts` rules: checksum, name distance, address-proof age, cross-document consistency. Return full `KycOutput`.
3. KYC UI polish: animated upload states, field-level pill colours, "confirm this detail" inline edit, escalation message.
4. Demo flow: pre-select K01 specimen → all fields auto-fill → statuses appear. Toggle between specimen personas (K01–K12 each has different issues).
5. Write domain tests for each KYC rule: expired address proof (91 days), name mismatch (edit distance > 2), GSTIN checksum fail, Udyam cross-check pass.

**Done when**:
- [ ] K01 specimen produces all-Valid KYC result
- [ ] At least one specimen produces `HumanReview` (by design from data pack)
- [ ] Address proof dated 2026-04-15 → Valid (90 days before DEMO_TODAY 2026-07-15); dated 2026-04-14 → Failed
- [ ] `tsc --noEmit` clean, tests pass, `git commit`

---

## P8 — Tracker & WhatsApp Skin

**Goal**: `/whatsapp` channel-agnostic skin + tracker fully simulated.

**Tasks**:
1. `/whatsapp` page: same `domain/flow.ts` state machine, different UI skin (chat bubbles, WhatsApp-green accent, keyboard-aware layout). Share all API routes with `/journey`.
2. Tracker: 5 stages with deterministic timestamps derived from `createdAt + typicalInstallDays`. Animated progress bar. "Simulated" badge on clock.
3. Simulated WhatsApp messages: pre-written templates in en/hi/pa for each stage transition. "Simulated" label on each bubble.
4. "Need a person" button: escalates to `HUMAN_HANDOFF`, shows "callback within 2 hours (Simulated)" message.

**Done when**:
- [ ] `/whatsapp` completes same journey as `/journey` with different visual skin
- [ ] Tracker shows correct stage given a token with `createdAt` 3 days ago
- [ ] All WhatsApp bubbles carry "Simulated" label
- [ ] `tsc --noEmit` clean, `git commit`

---

## P9 — Impact, Console & Trust Pages

**Goal**: `/impact`, `/console`, `/trust` pages complete and data-honest.

**Tasks**:
1. `/impact` — Read `public/aggregates.json` (from `scripts/build-aggregates.ts`). Render: funnel chart, segment breakdown, GSTIN vs non-GSTIN activation comparison, top drop reasons, projected improvement scenarios. All numbers from JSON; labelled "target" where projected.
2. `/console` — Hand-off queue (synthetic, in-memory): leads in `HumanReview` or `HUMAN_HANDOFF` state. Propensity-ranked synthetic lead list (GSTIN present + multi-site = higher score). No real customer data displayed.
3. `/trust` — 1-page privacy note: data collected, purpose, retention (tab session only), how OCR data is handled, DPDP consent mechanism, "Simulated" items listed.
4. Impact page: zero third-party analytics scripts; all chart components built in-house or with a permissive-license charting library.

**Done when**:
- [ ] `/impact` funnel numbers match `public/aggregates.json` exactly (automated check)
- [ ] `/trust` lists every simulated feature
- [ ] `/console` renders propensity-ranked synthetic leads with no real PII
- [ ] `tsc --noEmit` clean, `git commit`

---

## P10 — Security Hardening

**Goal**: All AGENTS.md non-negotiables verified and enforced.

**Tasks**:
1. HTTP security headers via `next.config.ts`: `Content-Security-Policy` (no `unsafe-inline` for scripts; self-host only), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
2. CSP: no external scripts, no external fonts (verify next/font inlines correctly), no analytics.
3. Confirm zero `NEXT_PUBLIC_` env vars carry secrets (automated grep).
4. Confirm `logSafe()` is used on every API route (grep for raw `console.log` in `src/app/api/`).
5. Confirm no stack traces reach client (error boundary returns generic message; test with thrown error).
6. Confirm no `any` without justification comment (ESLint strict).
7. Penetration-lite: attempt to call `/api/lookup/gstin` without body → 400; with oversized payload → 413; with SQL-injection-attempt string → 400 (Zod rejects); exceed rate limit → 429.
8. Audit all `import` from `src/server/` — must never appear in `src/components/` or `src/app/(client pages)`.

**Done when**:
- [ ] `curl -I https://<deployed-url>/` shows all required headers
- [ ] Zero `NEXT_PUBLIC_` vars in `.env.example` that contain the word "key", "secret", or "token"
- [ ] ESLint passes with zero warnings
- [ ] All penetration-lite tests pass
- [ ] `git commit`

---

## P11 — Tests & Mobile QA

**Goal**: Full test coverage, mobile devices validated.

**Tasks**:
1. Unit tests: ≥ 90% branch coverage on `src/domain/` (Vitest coverage report).
2. API integration tests: all routes, all error paths (400, 429, 500 fallback).
3. Playwright e2e:
   - Happy path (en): GSTIN → advisor → quote → KYC K01 → tracker
   - Hindi path: same with language=hi
   - Non-GSTIN path: skip → advisor → quote (only 15 products eligible) → KYC → tracker
   - Human handoff: "Talk to a person" mid-journey → HUMAN_HANDOFF state
   - Rate limit: 11th advisor request in window → 429 toast
4. Manual mobile QA checklist:
   - [ ] 360 px: no overflow, sticky button visible, tap targets ≥ 44 px
   - [ ] 390 px (iPhone 14): safe-area padding correct
   - [ ] 430 px: no gaps
   - [ ] Tablet 768 px: layout adjusts
   - [ ] `prefers-reduced-motion` media query: animations disabled
   - [ ] WCAG AA contrast: check with browser DevTools
5. Lighthouse mobile score ≥ 90 performance, 100 accessibility, 100 best practices.

**Done when**:
- [ ] `vitest run --coverage` reports ≥ 90% branch coverage on `src/domain/`
- [ ] All Playwright e2e tests pass in headed Chrome
- [ ] Lighthouse mobile scores meet targets
- [ ] `git commit`

---

## P12 — Deploy Prep

**Goal**: App deployable to Vercel (or equivalent) with one command; env vars documented.

**Tasks**:
1. `next.config.ts`: set `output: 'standalone'` if needed; configure image domains (none — self-hosted only).
2. `.env.example` finalised with all required vars and inline comments.
3. `vercel.json` (if needed): route rewrites, edge config.
4. Confirm `source/`, `data/raw/`, `.env` are absent from build output.
5. Seed Vercel environment variables (non-secret ones only in this chat; `GEMINI_API_KEY` and `ORDER_TOKEN_SECRET` set directly in Vercel dashboard — tell the human what to paste).
6. Run `vercel --prod` and confirm all routes return 200.
7. Run Lighthouse against the deployed URL.

**Done when**:
- [ ] `https://<prod-url>/` loads in < 2 s on mobile (Lighthouse)
- [ ] All 6 pages return 200
- [ ] No `source/` or `data/raw/` files in deployed bundle (verify via Vercel file explorer)
- [ ] `GEMINI_API_KEY` works in production (advisor gives real AI response)
- [ ] `git commit` (deploy config only)

---

## P13 — Polish & Demo

**Goal**: Hackathon-judge-ready: fast, beautiful, honest, consistent with the deck.

**Tasks**:
1. Cross-check every number and claim against `source/Mighty Rabbits.pdf`. Fix any inconsistency.
2. Landing page (`/`) hero: headline, sub-headline, three-language toggle, "Start your journey" CTA, one-line stat (7.4% → target activation rate).
3. Micro-animations: step progress, pill status transitions, tracker stage completion — all respect `prefers-reduced-motion`.
4. Demo script doc (`docs/DEMO_SCRIPT.md`): 5-minute walkthrough for judges, including which specimen (K01–K12) to use for each scenario (happy, mismatch, human-review).
5. QR code on landing page pointing to live URL (for judges scanning from the deck).
6. Final `git tag v1.0.0-demo` and push.

**Done when**:
- [ ] All deck numbers match `/impact` page
- [ ] Demo script complete and rehearsed
- [ ] `git tag v1.0.0-demo` pushed
- [ ] Live URL returns < 2 s TTFB on mobile network

---

## Assumptions

1. **Segments**: The deck uses four segments. The data confirms: `micro` (Micro retail & services), `prof` (Professional offices), `multi` (Small multi-site businesses), `mfg` (Small manufacturers).
2. **Catalogue as source of truth**: Eligibility rules come entirely from `product_catalogue.csv` fields. No overrides in code.
3. **Pricing**: Demo uses `price_min_inr_per_month` as the displayed price. The range is shown as context. No dynamic pricing.
4. **Registry timing**: Both GSTIN and Udyam lookups are padded to a constant time class (~150 ms) to prevent timing-based enumeration.
5. **Token expiry**: Order tokens expire in 72 hours for the demo (configurable via env).
6. **KYC documents required**: For GSTIN-registered businesses: GST certificate + signatory ID + address proof. For non-GSTIN: Udyam (if present) + signatory ID + address proof. GST certificate is not required if `hasGstin=false`.
7. **Gemini model**: Default `gemini-2.0-flash-001` for speed. Configurable via `GEMINI_MODEL` env var.
8. **State storage**: Journey state lives in React component state + URL hash (base64-encoded, non-sensitive fields only). No `localStorage` for PII.
9. **WhatsApp skin**: Shares all domain logic and API routes with `/journey`; only the visual layer differs.
10. **K05 missing Udyam**: Noted that K05 has no `udyam_certificate.png` in the data pack — the app must handle optional Udyam gracefully.

---

## Open Questions for the Human

| # | Question | Blocking which phase |
|---|----------|---------------------|
| Q1 | **Bundle compositions from the deck**: The deck mentions four pre-named bundles (e.g. "Starter", "Growth", "Business", "Enterprise"). Should these appear as named bundles in the advisor, or should the bundle always be generated fresh from the need-set rules? | P3, P6 |
| Q2 | **Pricing**: Should the displayed price always be `price_min_inr_per_month`, or the midpoint of the range, or a fixed value from the deck? | P3, P6 |
| Q3 | **Which Gemini model to use**: Flash (faster, cheaper) vs Pro (better extraction)? The `GEMINI_MODEL` env var allows switching, but which default for the demo? | P5 |
| Q4 | **Deployment target**: Vercel (assumed)? Or another host? Does the account already exist? | P12 |
| Q5 | **Order token secret**: Will you generate and paste `ORDER_TOKEN_SECRET` into Vercel dashboard, or do you want it auto-generated during deploy? | P12 |
| Q6 | **Console / hand-off queue**: Should the `/console` page be password-protected (simple HTTP basic auth via middleware), or publicly accessible for the demo? | P9 |
| Q7 | **Language auto-detect**: Should the app auto-detect browser language and default to `hi` / `pa` / `en`, or always start in English with an explicit toggle? | P2, P6 |
| Q8 | **Yearly plan discount**: 10% discount assumed. Is there a different figure in the deck? | P3 |
| Q9 | **KYC document requirement for non-GSTIN users**: Can a non-GSTIN user substitute a shop lease / electricity bill as address proof, or is signatory ID always mandatory regardless of GSTIN status? | P7 |
| Q10 | **Impact projections ("target" labels)**: The deck shows projected metrics (e.g. target activation rate after Accel Sathi). What specific numbers should appear on `/impact` as "target"? Or shall we leave the target column blank until you confirm? | P9 |
