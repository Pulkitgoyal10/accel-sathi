# Accel Sathi — Solution Built and Validated (Current State)

**Re-verified 2026-11-24 by task T11, on branch `task/T11-final-verification`, from the commands listed in section 1. See `1_PROBLEM_AND_SOLUTION.md` for the case and the wording rules (§9).**

**Reading key:** **VALIDATED** = a passing test or command, run in T11 or named with its date. **BUILT, UNVERIFIED** = exists in code, not confirmed by a run. **SIMULATED** = a deliberate mock, tagged "Simulated" on screen. Do not upgrade a BUILT, UNVERIFIED line without running the check. **NOT GREEN** = a check that failed and has not been explained away.

---

## 1. Snapshot (what the commands showed on 2026-11-24)

| Item | Status |
|---|---|
| Typecheck, lint | **VALIDATED** — `npm.cmd run typecheck` and `npm.cmd run lint` exit 0 |
| Unit tests | **VALIDATED** — `npm.cmd test`: 319/319 passing, 34 files (after R2a, 2026-11-25) |
| Production build | **VALIDATED** — `npm.cmd run build` exit 0, 28 pages generated, no type or lint errors |
| Secret scanner | **VALIDATED** — `npm.cmd run check:secrets` (after build) passes. The long-token pattern skips only `docs/lighthouse-*.json`, which is still scanned for the Gemini key pattern |
| E2E, local | **VALIDATED** — 36/36 passing: 12 tests × Mobile-390x844, Mobile 360x800, Desktop-1280x800. The local web server runs with `GEMINI_API_KEY` blank (template mode), so these runs do not exercise live Gemini |
| E2E, production | **NOT GREEN, cause found** — `BASE_URL=https://accel-sathi-pkwc.vercel.app`, Mobile-390x844, full suite from one address. Before the test change: 10/12, 11/12, 10/12. Cause 1 (test d): live Gemini makes `/api/advisor` take 1.3 s to 11.5 s per call (six timed calls), and the test waited 10 s; fixed in the test by waiting up to 30 s. Cause 2 (tests b, e): `/api/lookup/gstin` and the specimen routes answered HTTP 429 (limit 10 lookups a minute per client) when a suite ran from one address, especially runs back to back; this is the app's intended rate limit, not changed. After the test change, four more full runs gave 12/12, 11/12, 11/12, 11/12; each remaining failure was a lookup test (b or e) hit by a 429. Local E2E is unaffected (36/36 before the change; `quality-gate` 8/8 after). A clean production run needs a quiet minute between runs |
| Production health | **VALIDATED** — `GET /api/health` returned HTTP 200 `{"ok":true,"status":"healthy","demoMode":true,"aiConfigured":true}` at https://accel-sathi-pkwc.vercel.app/. `/trust`, `/console`, `/browse`, `/docs/api`, `/impact`, `/whatsapp` each returned HTTP 200. Which commit Vercel is serving was not checked (Vercel MCP not connected); the T7 feed and T10 `/docs/api` being live suggests it is current |
| Production live feed | **VALIDATED** — `GET /api/console/feed` on production returned `"source":"redis"` and three events (`micro`, `P04`, `P07`) written by the production E2E runs' orders. So the Upstash variables work from the deployed app and an order reaches the feed |
| Ranking (TOPSIS) | **VALIDATED** — weights price 0.35, segment fit 0.30, install speed 0.20, popularity 0.15, one product per catalogue slot in category mode. Tests: `tests/domain/ranking.test.ts`, `tests/domain/bundle.test.ts` |
| Receipt explainability | **VALIDATED** — S3 shows a collapsible "Why this one?" per slot with 2+ options, a "Not picked for your business type" list and a segment spend line from `aggregates.json`. Test: `tests/components/Step3Quote.test.tsx`. Hindi/Punjabi strings pending human review (`docs/I18N_REVIEW.md`) |
| Rule registry | **VALIDATED** — `src/domain/rules.ts` `RULE_REGISTRY`: 6 eligibility rules (R_TIER, R_EMP, R_SITES, R_GSTIN, R_DEP, R_TERM) and 7 KYC rules, each with id, version `1.0.0`, title, checks and an illustrative basis. `eligibility.evaluate()` iterates it. Test: `tests/domain/rules.test.ts` |
| Import boundary | **VALIDATED** — ESLint rules on `src/domain/**` ban AI, network, framework, server, `node:*`, `process` and `mcp/` imports; `tests/security/boundary.test.ts` proves them with the ESLint API. `.github/CODEOWNERS` lists `/src/domain/`, but GitHub enforces it only if branch protection requires code-owner review (**not checked**) |
| Decision trace | **VALIDATED** — `/api/advisor`, `/api/quote`, `/api/kyc/evaluate` return a trace ID (`x-trace-id` header and `traceId` field) and log one `[DECISION]` line of rule codes only. Test: `tests/server/decisionTrace.test.ts` |
| `/trust` | **VALIDATED** (render and E2E reachability) — rule table generated from `RULE_REGISTRY`, STRIDE table with the audit log marked "Roadmap", and a "What the live feed contains" note |
| GST-free quick browse (`/browse`) | **VALIDATED** — rule-driven split via `R_GSTIN` with `hasGstin:false` (15 of 25 products need no GSTIN; the page's own toggle reads "Show all 25 · 10 need a GSTIN"); a pick carries into S1/S2/S3 through `pickedProductIds`. Tests: `tests/domain/browse.test.ts`, `tests/components/BrowseList.test.tsx`, `tests/server/browsePick.test.ts`, `e2e/browse.spec.ts` (passes on all three local projects and on production Mobile-390x844) |
| Live demand signal (`/console`) | **VALIDATED** — one anonymous event per successful order (`{segment, productIds, ts}`, Zod strict), Upstash write with in-memory fallback, errors swallowed, 5 s polling that pauses when the tab is hidden. Local tests: `tests/security/demandSignal.test.ts`, `tests/server/demandSignal.test.ts`, `tests/server/consoleFeed.test.ts`; production evidence in the "Production live feed" row |
| Order integrity (R1) | **VALIDATED** (locally by unit and E2E test, 2026-11-25) — `/api/quote` and `/api/advisor` return a signed `quoteToken` (HS256, typ `quote`, 2 h; payload = enums and integers only: minimal profile, item IDs and quantities, totals, rule codes, trace ID; no GSTIN/Udyam, masked or not). `POST /api/order` takes only `{ consentToken, quoteToken, yearly?, segment? }`, verifies both tokens, **recomputes** the bundle with `buildBundle` + `quote()` at price mode "mid", and returns 409 `QUOTE_STALE` if the catalogue no longer gives the signed totals or items. No price, product name, mask or order date is read from the body; `priceMode` sent to `/api/quote` has no effect (R-13; R3 removed it from the schema). Order token and `/api/tracker` no longer carry `maskedGstin`/`maskedUdyam`. Before the fix the step-0 test failed with `expected 1 to be 2046`. Tests: `tests/security/orderIntegrity.test.ts` (10: ₹1 tamper, old body → 400, free-text mask absent, quote token carries no identifiers, forged / expired / wrong-type token → 401, priceMode min = mid, stale catalogue → 409, 20 seeded profiles quote → order never 409 and totals equal); `tests/server/{orderIdempotency,consoleFeed,channels_parity,server}.test.ts`; E2E happy path places an order on 390 and 360 px. **Not exercised on production** |
| Add-ons from the catalogue (R2a) | **VALIDATED** (locally by unit and E2E test, 2026-11-25) — S3 add-on cards come only from `/api/quote` / `/api/advisor` `addons`, computed by `addonCandidates()` in `src/domain/bundle.ts`: catalogue products whose slot is in `ADDON_SLOTS` (`static_ip`, `cctv`, `failover`, `mobile`: a slot list, not product IDs), eligible for the profile, not already in the bundle, priced with the same `getProductPrice` ("mid") and quantity as `buildBundle`. Each card discloses `alsoAdds`, the product R_DEP would auto-add (same `pickPrerequisite` helper `buildBundle` uses): on the kirana AirFiber bundle Static IP says "Also adds Biz Fibre 100 (rule R_DEP)" before the tap; Cloud CCTV adds nothing. After a toggle S3 shows "Updated by rules: R_DEP" (or "no rule outcome changed") from `changedRuleIds()`. Removing an add-on also drops what R_DEP added only for it. `Step3Quote.tsx` holds no product ID, name or rupee literal. Tests: `tests/domain/addons.test.ts` (9), `tests/components/Step3Quote.test.tsx` (4 new: rendered = API, re-quoted unit price = card price, rule diff, error state), `e2e/addons.spec.ts` (CCTV tap: receipt gains a Cloud CCTV line and the total moves by exactly that line; sticky CTA does not cover the end of S3) on Mobile-390x844 and Mobile 360x800. **Not exercised on production** |
| Honest SLA copy (R2a) | **VALIDATED** (by grep and unit test, 2026-11-25) — every "within 2 hours" / "2-Hour" callback or review promise on the journey now reads as Simulated (text prefix or a Simulated pill); "Guaranteed within 2 hours" on S5 is now "2-hour target" + Simulated pill; `care@accelbusiness.in` is gone (withdraw = close the tab or tap Reset; nothing is stored); hi/pa retention note is conditional ("would be"); the template explanation's install sentence comes from `computeTrackerTimeline` (omitted without it) instead of a fixed "5 to 8 business days". The `/console` page's "2-hour SLA" sits under its existing "Simulated Environment" pill. New and changed hi/pa strings are listed in `docs/I18N_REVIEW.md` as pending review |
| Order idempotency | **VALIDATED** (locally by unit test, body-bound since R3, 2026-11-25) — optional `Idempotency-Key` UUID v4 on `POST /api/order`, 2-hour store keyed by sha256(key). Each entry also stores sha256 of the canonical JSON of the validated body: same key + same body → stored order with `Idempotent-Replay: true` and no second demand event; same key + different body → 409 `IDEMPOTENCY_KEY_REUSED` (also when two such requests race). Consent and quote tokens are verified **before** the replay lookup, so a replay with an invalid consent or quote token gets 401. The S5 and `/whatsapp` clients drop the key and retry once with a fresh key on 409 (`postOrder` in `src/lib/orderKey.ts`). Test: `tests/server/orderIdempotency.test.ts` (13). **Not exercised on production.** |
| Lookup timing (R3) | **VALIDATED** (test, locally, 2026-11-25) — `/api/lookup/gstin` and `/api/lookup/udyam` hold every response except a 429 to `LOOKUP_FLOOR_MS` = 150 ms + 0–20 ms jitter from request start, Zod failures included (`src/server/lookupTiming.ts`). `tests/security/lookupTiming.test.ts`, 15 calls per class: before the fix GSTIN medians were hit 0.4, typo 1.0, unknown 59.9, garbage 62.5, empty body 0.9 ms; after, 170.9–171.5 ms (Udyam 170.9–172.1 ms), every pair < 25 ms apart; then passed 3 runs in a row (all medians 157.1–172.2 ms, largest pair gap 15.1 ms). Near-match only when the format or GSTIN checksum fails (`tests/security/nearMatchGate.test.ts`: checksum-valid unknown → NOT_VERIFIED, no neighbour probing). **Not measured on production** (network jitter there is larger than the 20 ms window) |
| Price options and client IP (R3) | **VALIDATED** (unit test, 2026-11-25) — `/api/quote` has no `options` any more: the yearly discount is the server constant `YEARLY_DISCOUNT_PERCENT` = 10 (`src/domain/quote.ts`) and the price mode is "mid"; a body sending `yearlyDiscountPercent: 50` or `priceMode: "min"` still parses and gets 10 % and the "mid" total (`tests/security/orderIntegrity.test.ts`). `getClientIp` prefers `x-vercel-forwarded-for`, then the first `x-forwarded-for` entry, then `x-real-ip`, with the Vercel trust assumption in a comment (`tests/security/clientIp.test.ts`) |
| Verifiable receipt (R5) | **VALIDATED** (locally by unit and E2E test, 2026-11-25) — `POST /api/verify { token }` (Zod strict, rate limit "writes", no-store) accepts a quote or order token, checks signature and expiry (`verifyReceiptToken` in `src/server/tokens.ts`), then calls the **same** `recomputeFromQuoteToken` as `/api/order` and returns only `{ genuine, recomputed, matches, code, items[{id,name,qty,monthlyInr}], monthlyTotalInr, ruleCodes, expiresAt }`, checked against `VerifyResponseSchema` before it leaves. Items, names and prices come from today's catalogue; a tampered token returns `TOKEN_INVALID` with no items, total or rule codes; expired → `TOKEN_EXPIRED`; a genuine token the catalogue no longer reproduces → `MISMATCH` (matches:false). Order tokens now also carry the enums-only quote profile and rule codes so they can be recomputed; order tokens signed before R5 → `NOT_RECOMPUTABLE`. `/verify` page reads the token from the fragment (never the query string), shows three pills (Genuine signature, Recomputed by rules, Matches), the items, the monthly total and rule codes linking to `/trust#rule-<ID>`. S3 shows a "Verify this price" link (new tab) and a client-side QR (`qrcode` → data: PNG). Browser call in `src/lib/verifyClient.ts` (`verifyToken`) for R7. Tests: `tests/server/verify.test.ts` (12), `e2e/verify.spec.ts` (3: S3 → link → three green pills and the same total; tampered ₹1 link → not genuine, no items; empty state + paste) on Mobile-390x844 and Mobile 360x800. en/hi/pa strings pending review (`docs/I18N_REVIEW.md` "R5 changes"). **Not exercised on production** |
| "Try to break it" attack panel (R7) | **VALIDATED** (locally by unit and E2E test, 2026-11-25) — `/break-it`: four fixed attacks, each run only on tap against the same server, no free-text input (payloads are constants in `src/lib/breakIt.ts`). A1 Forge a price: consent (3 boxes) → real kirana `/api/quote` → total edited to ₹1 in the browser, signature kept → `/api/verify` `TOKEN_INVALID` and `/api/order` 401 → **Blocked**. A2 Send your own price: order with a ₹1 bundle and no quote token → 400 → **Blocked**. A3 Talk the AI into it: prompt injection with a synthetic phone and email in en/hi/pa → same monthly total as a plain kirana advisor call made on page load → **Redacted** (+ Recomputed), with an X-ray of `aiInput`, the exact scrubbed text the model gets. A4 Scrape the registry: 3 GSTIN lookups (registry hit, 1-char typo, checksum-valid unknown) timed in the browser; held if all ≥ 150 ms and spread < 60 ms ("same time class"); never more than 3 calls. A card shows **Unexpected** in red when the server answers but the defence did not hold, and **Could not run** (amber) on network/429/5xx. No attack sends a `segment`, so nothing reaches `/console`; A1/A2 never create an order. `/api/advisor` now returns `aiInput` (after `scrubPii` and the 500-char cap; empty without free text), and its output is checked against `AdvisorResponseSchema` (`src/lib/advisorContract.ts`) before it leaves. Linked from the top of `/trust` and the S3 receipt footer (new tab). Tests: `tests/components/BreakIt.test.tsx` (16, incl. the Unexpected path for every card), `tests/security/breakItPayloads.test.ts` (3, payloads against the real routes), `tests/server/advisor.test.ts` (+4 for `aiInput`), `e2e/break-it.spec.ts` (3: A1 Blocked, A3 Redacted, links) on Mobile-390x844 and Mobile 360x800. en/hi/pa strings pending review (`docs/I18N_REVIEW.md` "R7 changes"). **Not exercised on production** |
| AI explanation guard (R4) | **VALIDATED** (locally by unit test with Gemini mocked, 2026-11-25) — `checkExplanation()` in `src/server/explanationGuard.ts` runs on every AI-written explanation before it is returned. It rejects (a) any rupee amount (`₹`, `Rs`, `INR`, `रु`, `ਰੁ` before the number, or rupees/रुपये/ਰੁਪਏ after it; ASCII, Devanagari or Gurmukhi digits; en-IN grouping) that is not an item line price, the monthly total, the yearly monthly equivalent (`YEARLY_DISCOUNT_PERCENT`, same formula as `quote()`) or the setup fee; (b) banned claims in en/hi/pa: free/मुफ्त/ਮੁਫ਼ਤ, immediate/instant/तुरंत/ਤੁਰੰਤ, guarantee/गारंटी/ਗਾਰੰਟੀ, "I chose"/"मैंने … चुना"/"ਮੈਂ … ਚੁਣਿਆ"; (c) more than 5 sentences or 600 characters. Plain counts ("15 of 25 products", "2 staff", "10%", "24 months") are not checked. On rejection `explainRecommendation` returns the template with `templateReason` `GUARD_<reason>` (also passed through `/api/advisor`), and logs the reason code only, never the text. The explanation prompt now says "The rules engine chose this bundle; you only explain it. Do not promise speed, discounts or free services." Tests: `tests/server/explanationGuard.test.ts` (28: template output for kirana, clinic, factory and multi-site profiles in en, hi and pa passes; a correct sentence with counts, the real total, line price, yearly figure and setup fee passes; Devanagari/Gurmukhi digits parsed; the audit Hindi "free and immediate" sentence, a wrong ₹1,500 total and each banned claim in three languages → template). **Not tried against live Gemini** (how often real output falls back to the template is unmeasured) |
| Judge MCP server | **VALIDATED** (tools and boundary by unit test; start-up by a manual `initialize` + `tools/list` over stdio on 2026-11-24) — `mcp/judge-server.ts`, read-only, five tools. **Not tried inside Claude Desktop.** Setup: `plan/MCP_SETUP.md`. Test: `tests/mcp/judge.test.ts` |
| API reference (`/docs/api`) | **VALIDATED** — rendered from the Zod request schemas, placeholder examples only. Test: `tests/docs/apiDocs.test.tsx`; HTTP 200 on production. The human still has to confirm a clean browser console |
| Demo readiness | **BUILT, UNVERIFIED** — no run on a real phone; voice and live Gemini are mocked or switched off in the automated tests. The 9.5/10 figure from earlier runs was a self-assessment, not a measured result |

## 2. Leak-to-feature map

| Leak | Journey step | Status |
|---|---|---|
| L1 Visits | S2 | **BUILT** — voice uses the browser's own speech service; the E2E tests mock it |
| L2 Slow/complex quote | S3 | **VALIDATED** (E2E quote and receipt) |
| L3 KYC paperwork | S4 | **VALIDATED** rules (E2E scenarios K01, K03, K07); documents, OCR and e-sign are **SIMULATED** |
| L4 GSTIN gate | S1, S4 | **VALIDATED** (GSTIN-optional path, checksum, near-match E2E); registry data is **SIMULATED** (synthetic) |
| L5 No visibility/long wait | S5 | **VALIDATED** (tracker E2E); UPI mandate, WhatsApp delivery and the tracker clock are **SIMULATED** |
| L6 Language fit | all | **BUILT** for English, Hindi, Punjabi — E2E covers a Hindi path and a Punjabi switch; native-speaker review is pending |

## 3. Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router), React 19, Tailwind CSS 4, TypeScript strict |
| Validation | zod (API inputs and AI output) |
| AI | `@google/genai` (Gemini), server-only; template fallback; one retry on a lighter model on quota or model errors |
| Tokens | `jose`, HS256, 2-hour life |
| Rate limiting, live feed, idempotency | `@upstash/ratelimit` + `@upstash/redis`; in-memory fallback if the variables are unset |
| Voice | Browser Web Speech API |
| Tests | Vitest + Testing Library; Playwright + axe-core |
| Charts | Recharts (`/impact`) |
| Hosting | Vercel, serverless, no database of people |

Installed but not imported anywhere in `src/`: `framer-motion` and seven of the eight `@radix-ui/*` packages (only `react-slot` is used).

## 4. Architecture

```
Client (sessionStorage only) → Guard (CSP nonces, rate limit, Zod) → Explain (Gemini / template) → Decide (src/domain rules) → Respond (masked, signed token)
```

- `src/domain/` — pure TypeScript: `rules.ts`, `eligibility.ts`, `bundle.ts`, `ranking.ts`, `browse.ts`, `kyc.ts`, `gstin.ts`, `quote.ts`, and others. Lint-bounded (section 1).
- `src/server/` — `ai.ts`, `tokens.ts`, `decisionTrace.ts`, `demandSignal.ts`, `idempotency.ts`, `scrubber.ts`, `logSafe.ts`, `schemas.ts`, `apiDocs.ts`.
- API routes: `advisor`, `consent`, `console/feed`, `handoff`, `health`, `kyc/evaluate`, `lookup/gstin`, `lookup/udyam`, `order`, `quote`, `specimen/[id]/[doc]`, `tracker`, `verify`.
- Pages: `/`, `/browse`, `/journey`, `/whatsapp`, `/impact`, `/console`, `/trust`, `/docs/api`, `/prototype`, `/verify` (R5: paste or open a price link; token in the URL fragment `#t=…`), `/break-it` (R7: "Try to break it", four live attack cards; linked from `/trust` and the S3 receipt).

## 5. Security measures (all in code; test status in section 1)

1. No customer database, no accounts, no stored chats. State lives in `sessionStorage` and signed, expiring tokens. The only server-side writes are the anonymous demand event and the idempotency record, both with expiry.
2. `.env*`, `data/raw`, `source/`, lead CSVs are git-ignored; `check:secrets` scans bundles and tracked files.
3. Masked identifiers on screen; **no identifier at all in quote or order tokens** (the tab holds the mask for display); the order price is recomputed on the server from a signed quote token and never read from the request (R1); 10 KB body limit; salted-hash IP rate limiting; nonce-based CSP.
4. The AI never sets a price, eligibility or KYC outcome and has no tools.
5. Every simulated part carries a "Simulated" tag by design.
6. Decision boundary enforced by lint and test; every rule outcome carries rule ID, version and decision.

## 6. Known issues

1. **Production E2E is not reliably green** (section 1): the app's per-client rate limit (HTTP 429) trips lookup tests when a full suite runs from one address, and live Gemini latency can reach 11 s. Not an app defect, but the production suite cannot be run twice in a row.
2. **Low** — voice unsupported in Firefox; the button is disabled with a tooltip.
3. **Low** — Gemini latency or quota falls back to templates; the tag changes to "Template".
4. **Low** — `aggregates.json` cannot be regenerated without the git-ignored lead CSV; the compiled file is committed.
5. **Medium (pitch)** — any bundle price in the deck must match what the site computes. Old deck and script prices (for example ₹6,642) do not; `docs/DEMO_SCRIPT.md` now uses live computed prices only.
6. **Medium (demo)** — Hindi and Punjabi strings need native-speaker review.
7. **Medium** — voice and live AI are unverified on a real phone.
8. **Low** — the clinic bundle contains two broadband lines (AirFiber 100 and Fibre 100): the failover product requires a fibre base, so the rule adds it (reason shown on the receipt). Expect the question.
9. **Low** — the three test orders from the production E2E runs sit in the production live feed until they age out of the 50-event list or the 7-day expiry.
10. **Low (dev)** — R1's quote token needs `TOKEN_SECRET` even for the local `next start` E2E server; a fresh git worktree has no `.env.local`, so set a throwaway `$env:TOKEN_SECRET` (32+ chars) in the same PowerShell call as `npx.cmd playwright test`, or every advisor call returns 500.
11. **Low** — on the kirana (AirFiber) bundle, Static IP and Backup Failover need a fibre line; their cards now say so before the tap ("Also adds Biz Fibre 100 (rule R_DEP)"). Demo the add-on beat with Cloud CCTV.

## 7. Not built (do not imply these are real)

- Real GSTN, Udyam, DigiLocker or e-sign integrations.
- Real bank/NPCI payments.
- Meta WhatsApp Cloud API (the WhatsApp skin is a UI simulation).
- Real OCR (document data is pre-extracted specimen JSON).
- 30-day document deletion (nothing is stored), partner isolation or attribution, a production-grade propensity model beyond the demo view in `/console`.
- A tamper-evident audit log (marked "Roadmap" on `/trust`).

## 8. Configuration (names only, never values)

| Variable | Required? | Purpose |
|---|---|---|
| `TOKEN_SECRET` | Required | Signs tokens; app fails closed if missing |
| `DEMO_TODAY` | Required | Fixed "today" for the address-proof recency check |
| `NEXT_PUBLIC_DEMO_MODE` | Required | Shows "Simulated" badges and the demo drawer |
| `GEMINI_API_KEY` | Optional | Enables AI mode; template mode otherwise |
| `GEMINI_MODEL`, `AI_DAILY_CAP` | Optional | Model selection and daily call cap |
| `UPSTASH_REDIS_REST_URL/TOKEN` | Optional | Shared rate-limit, live-feed and idempotency store; in-memory fallback if unset. Set on production (confirmed by the feed's `"source":"redis"`) |
