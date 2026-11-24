# Accel Sathi — Solution Built and Validated (Current State)

**Reconciled against the last agent run, 2026-11-22, and the team's own corrections. See `1_PROBLEM_AND_SOLUTION.md` for why this exists, and `3_PLANNED_NEXT.md` for what changes next.**

**Reading key for this file:** a line marked **VALIDATED** has an actual passing test or command behind it. A line marked **BUILT, UNVERIFIED** exists in code but has not been run and confirmed. A line marked **SIMULATED** is a deliberate mock, tagged "Simulated" on screen. Do not upgrade a BUILT, UNVERIFIED line to VALIDATED without actually running the check.

---

## 1. Snapshot

| Item | Status |
|---|---|
| Branch | `main`, one commit ahead of `origin/main` (`5587a95`) |
| Production build | **VALIDATED** — clean, 25 static/serverless routes, zero TypeScript or ESLint errors |
| Unit tests | **VALIDATED** — 294/294 passing, 32 files (run 2026-11-24, after T10) |
| E2E tests | **VALIDATED** — 36/36 passing on 2026-11-24, re-run after T6 (12 per project × Mobile-390x844, Mobile 360x800, Desktop-1280x800; the 12th is the `/browse` journey). The production run recorded in the "Production" row below was 11/11 before T6. Playwright's web server runs with `GEMINI_API_KEY` blank (template mode) so tests don't depend on live Gemini latency. Two assertions in `e2e/quality-gate.spec.ts` (a, d) were updated after T2 changed the bundle |
| Secret scanner | **VALIDATED** — `check:secrets` passes on 2026-11-24; the long-token pattern skips only `docs/lighthouse-*.json`, which is still scanned for the Gemini key pattern |
| Production | **VALIDATED** — https://accel-sathi-pkwc.vercel.app/ on Vercel (checked 2026-11-24). `GET /api/health` returned HTTP 200 `{"ok":true,"status":"healthy","demoMode":true,"aiConfigured":true}`. E2E against production on Mobile-390x844: 11/11 passing (`BASE_URL` set; Gemini was configured there, so these ran with live AI available). Vercel deployment status was not checked through the Vercel MCP (not connected). Upstash env vars not confirmed from outside; live-feed behaviour is for T7 |
| Ranking | **VALIDATED** — TOPSIS (price 0.35, segment fit 0.30, install speed 0.20, popularity 0.15) picks one product per catalogue slot in category mode; unit tests in `tests/domain/ranking.test.ts` (A/B/C matrix, edge cases) and `tests/domain/bundle.test.ts` ("category mode: one product per slot"). Bundle prices changed for category-mode requests (the advisor), so **deck prices must be re-reconciled** against the live site. Recipes and explicit product IDs are unchanged |
| Receipt explainability | **VALIDATED** — S3 receipt shows a collapsible "Why this one?" row per slot with 2+ options (winner score plus the other options' price, install days, segment fit, all read from `bundle.ranking`), a "Not picked for your business type" list from `bundle.notSelected`, and a segment spend line from `aggregates.json` `segmentTable`. en/hi/pa strings are in `docs/I18N_REVIEW.md` (pending human review). Tested in `tests/components/Step3Quote.test.tsx`; no horizontal scroll at 360 px (Mobile 360x800 E2E) |
| Rule registry | **VALIDATED** — `src/domain/rules.ts` `RULE_REGISTRY` holds 6 eligibility rules (R_TIER, R_EMP, R_SITES, R_GSTIN, R_DEP, R_TERM) and 7 KYC rules, each with id, version `1.0.0`, title, checks and an illustrative basis. `eligibility.evaluate()` iterates the registry; the 15 existing eligibility tests pass unmodified. `EligibilityReason` gained `ruleVersion` and `decision` (eligible / excluded / needs_review). `tests/domain/rules.test.ts` |
| Import boundary | **VALIDATED** — ESLint `no-restricted-imports` and `no-restricted-syntax` on `src/domain/**` (no AI, network, framework, server modules, `node:*`, `process`); `tests/security/boundary.test.ts` proves it with the ESLint Node API; `.github/CODEOWNERS` requires the code owner for `/src/domain/` (only enforced once branch protection requires code-owner review on GitHub) |
| Decision trace | **VALIDATED** — `validateRequest()` issues a random trace ID; `/api/advisor`, `/api/quote` and `/api/kyc/evaluate` return it (`x-trace-id` header and `traceId` body field) and write one `[DECISION]` log line of rule codes only (no reason text, profile values or identifiers). S3 receipt shows the first 8 characters. `tests/server/decisionTrace.test.ts` |
| `/trust` registry + STRIDE | **VALIDATED** — rule table rendered from `RULE_REGISTRY`; STRIDE table lists built controls and marks the tamper-evident audit log "Roadmap". en/hi/pa strings are in `docs/I18N_REVIEW.md` (pending human review) |
| GST-free quick browse (F29) | **VALIDATED** — `/browse` is a server component: `src/server/data.ts` `getCatalogue()` feeds `src/domain/browse.ts` `splitByGstin()`, which runs the registry's own `R_GSTIN` rule with `hasGstin:false` (no product-ID list, no new API route). A toggle ("Show all {total} · {n} need a GSTIN", computed) reveals the rest, each tagged with `R_GSTIN` and its reason text. A pick is held in `sessionStorage`, S1 still runs (GSTIN optional), S2 shows "You picked …", and `/api/advisor` accepts `pickedProductIds` (exact `P\d\d` IDs, max 5): the pick replaces any item in its slot, the bundle is rebuilt in productIds mode, and dependency auto-add still applies. Tests: `tests/domain/browse.test.ts`, `tests/components/BrowseList.test.tsx`, `tests/server/browsePick.test.ts`, E2E `e2e/browse.spec.ts`. en/hi/pa strings are in `docs/I18N_REVIEW.md` (pending human review) |
| Live demand signal (T7) | **VALIDATED** (locally; not yet checked on production) — `src/server/demandSignal.ts` records one anonymous event per successful order: `{segment, productIds, ts}` and nothing else (`DemandEvent`, Zod `.strict()`; segment is one of `micro|prof|multi|mfg`, IDs match `P\d\d`). With Upstash env it writes one pipeline (`ZINCRBY sathi:pop:<segment>`, `LPUSH sathi:feed`, `LTRIM 0 49`, 7-day `EXPIRE`) under an 800 ms timeout; without it, an in-memory equivalent. Errors are swallowed and logged with `logSafe`, so an order never fails because of it. `/api/advisor` and `/api/quote` pass `getPopularity(segment)` (10 s cache, 600 ms read timeout, `{}` on error) into `buildBundle`. `/api/order` takes an optional `segment` (sent by `Step5Tracker` and `/whatsapp`); if absent or invalid nothing is recorded. `GET /api/console/feed` (rate-limit category `feed`, 30/min, no-store) returns `{ok, events, productNames, source}`. `/console` shows a "Live now" panel (polls every 5 s, pauses when the tab is hidden, backs off to 30 s on errors, "Live feed paused" note, keeps the synthetic queue). `/trust` has a "What the live feed contains" note. **Production needs the `UPSTASH_REDIS_REST_URL/TOKEN` env vars**: in-memory state is per serverless instance, so without them the feed and counts differ between instances (the panel says so when `source` is `memory`). Tests: `tests/security/demandSignal.test.ts`, `tests/server/demandSignal.test.ts`, `tests/server/consoleFeed.test.ts`. en/hi/pa strings are in `docs/I18N_REVIEW.md` (pending human review). E2E re-run after T7 on Mobile-390x844 only: 12/12 |
| Order idempotency (T8) | **VALIDATED** (locally; not yet checked on production) — `POST /api/order` accepts an optional `Idempotency-Key` header (UUID v4, Zod `z.uuidv4()`; anything else gets HTTP 400 `INVALID_IDEMPOTENCY_KEY`). `src/server/idempotency.ts` stores the order response under `sha256(key)` for 2 hours (Upstash `SET NX EX` when configured, else in-memory, per instance). A repeat key returns the stored order with `Idempotent-Replay: true` and emits **no** second demand event; two simultaneous requests with one key resolve to one order. If the store is unavailable the order proceeds without idempotency (it never fails because of it). A request with no header behaves as before. The stored value is the order response (order ID, signed order token carrying only masked identifiers, tracker), not a person record. Client: `src/lib/orderKey.ts` makes one `crypto.randomUUID()` per attempt in `sessionStorage`, reuses it on retry and clears it after success (used by `Step5Tracker` and `/whatsapp`). Same key with a different body is not detected: it returns the first order. Tests: `tests/server/orderIdempotency.test.ts`. E2E re-run after T8 on Mobile-390x844 only: 12/12 |
| Judge MCP server (T9) | **VALIDATED** (tools and boundary by unit test; protocol start-up by a manual `initialize` + `tools/list` over stdio on 2026-11-24; not yet tried inside Claude Desktop) — `mcp/judge-server.ts` is a local, read-only stdio server (`npx.cmd tsx mcp/judge-server.ts`) with five tools: `list_rules`, `explain_rule`, `build_quote`, `leak_data`, `project_status`. Tool logic is plain functions in `mcp/judge-tools.ts`. `build_quote` takes only a synthetic profile (numbers, booleans, enums; extra fields rejected) and catalogue categories, and rejects any string that looks like a GSTIN, phone, PAN or 9+ digit run. It never reads popularity or the live feed. `@modelcontextprotocol/sdk` is a dev dependency, imported only from `mcp/`. ESLint now also bans `src/domain` importing `mcp/`. Setup for Claude Desktop on Windows: `plan/MCP_SETUP.md`. Tests: `tests/mcp/judge.test.ts` |
| API reference (T10) | **VALIDATED** (by unit test and a `next start` load returning HTTP 200 on 2026-11-24; the human still confirms a clean browser console) — every route's request schema now lives in `src/server/schemas.ts` and is imported back, so route files export only HTTP handlers. `/docs/api` is a server-rendered, read-only page (no new endpoint) built by `src/server/apiDocs.ts`: for each route and method it renders `z.toJSONSchema(schema)` (zod v4 built-in, no new dependency, `io: "input"`) plus a placeholder-only example ("DEMO-GSTIN-PLACEHOLDER", "Demo Traders"). The three routes without input (health, console feed, specimen) are listed with no schema. The page is English only (developer documentation) and is not linked from the main navigation. Tests: `tests/docs/apiDocs.test.tsx` (all routes listed, schema generated from Zod, rendered HTML has no GSTIN, 10-digit phone or PAN, every example parses against its schema, route files export only handlers). Zod emits `-9007199254740991`/`9007199254740991` bounds for `.int()`; these are schema constants, not identifiers |
| Demo readiness | **BUILT, UNVERIFIED** — 9.5/10 is the agent's own self-assessment; not confirmed by a live run on a phone |
| Phases | All planned P1–P13 complete, plus Gemini integration and voice stabilisation |

## 2. Leak-to-feature map (status as validated or built)

| Leak | Journey step | Status |
|---|---|---|
| L1 Visits | S2 | **BUILT** — voice depends on the browser's own speech support |
| L2 Slow/complex quote | S3 | **BUILT** |
| L3 KYC paperwork | S4 | **BUILT** (rules) — documents, OCR, and e-sign are **SIMULATED** |
| L4 GSTIN gate | S1, S4 | **BUILT** — registry data is **SIMULATED** (synthetic, not the real GSTN/Udyam registries) |
| L5 No visibility/long wait | S5 | **BUILT** — UPI mandate, WhatsApp delivery, and the tracker clock are **SIMULATED** |
| L6 Language fit | all | **BUILT** for English, Hindi, Punjabi — native-speaker review of the translations is still pending |

## 3. Tech stack (all free-tier, nothing paid beyond the team's own Claude Pro subscription)

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript (strict) |
| UI | React 19, Tailwind CSS 4 |
| Validation | zod (API and AI-output schemas) |
| AI SDK | `@google/genai` (Gemini), server-only |
| Tokens | `jose` — HS256 signed, 2-hour life |
| Rate limiting | `@upstash/ratelimit` + `@upstash/redis`, in-memory fallback if unset |
| Voice | Browser Web Speech API (native, en-IN/hi-IN/pa-IN) |
| Unit tests | Vitest + Testing Library |
| E2E tests | Playwright + axe-core (accessibility) |
| Charts | Recharts (`/impact`) |
| Hosting | Vercel (Node 20+), serverless, no database |

Installed but currently unused: three `@radix-ui/*` packages, `framer-motion` (CSS keyframes used instead).

## 4. Architecture already in place

```
Client (sessionStorage only) → Guard (CSP nonces, rate limit, Zod) → Explain (Gemini / template) → Decide (domain/ rules) → Respond (masked, signed token)
```

- `src/domain/` — pure TypeScript rules: `rules.ts` (registry), `eligibility.ts`, `bundle.ts`, `ranking.ts`, `kyc.ts`, `gstin.ts`. Its imports are restricted by lint (see section 1). This is the "decide" layer; the AI layer has no import path into it.
- `src/server/ai.ts` — Gemini calls, server-only, with a template-mode fallback when AI is off, slow, or over quota.
- `src/server/tokens.ts` — signed consent/order tokens, 2-hour life, no server-side row ever created for a person.
- `src/server/decisionTrace.ts` — builds rule-code-only outcomes for the decision trace log.
- `src/server/scrubber.ts`, `logSafe.ts` — PII masking and safe logging (GSTIN shown as `03•••••••••1ZB`, signatory ID last 4 only).
- `src/app/api/` — `advisor`, `consent`, `handoff`, `health`, `kyc`, `lookup`, `order`, `quote`, `specimen`, `tracker`.
- Public pages: `/`, `/browse`, `/journey`, `/whatsapp`, `/impact`, `/console`, `/trust`, `/prototype`.

## 5. Security measures already built (VALIDATED in code, see section 1 for test status)

1. No customer database, no accounts, no stored chats — state lives in `sessionStorage` and short-lived signed tokens only.
2. Secrets never committed; `.env*`, `data/raw`, `source/`, lead CSVs, and zip files are git-ignored by rule.
3. Masked identifiers everywhere they're displayed; 10 KB request body limit; salted SHA-256 IP hashing for rate limiting; nonce-based CSP.
4. AI never sets a price, eligibility result, or KYC outcome, and never sees full documents or full IDs.
5. Every simulated part carries an on-screen "Simulated" tag by design.
6. Mobile-first (360–430 px baseline), no horizontal scroll, 44 px tap targets.
7. Decision layer boundary enforced by lint and test, plus CODEOWNERS; every rule outcome carries a rule ID, version and decision; a random per-request trace ID links a quote to a codes-only server log line.

## 6. Known issues (by severity, as of the last agent run)

1. ~~Secret scanner false positive on `docs/lighthouse-*.json`~~ — fixed in T1.
2. **Low** — voice unsupported in Firefox; button disabled with a tooltip there.
3. **Low** — Gemini latency/quota falls back to templates automatically; tag changes to "Template."
4. **Low** — `aggregates.json` can't be regenerated without the git-ignored raw lead CSV; the compiled file is committed so this doesn't block anything.
5. **Medium (for the pitch)** — deck bundle prices differ from site-computed prices; reconcile the deck, or only ever quote live site numbers.
6. **Medium (for the demo)** — Hindi/Punjabi translations need a native-speaker review.
7. **Medium** — voice and AI live behaviour unverified on a real phone; the test suite mocks both the browser speech API and the Gemini client.

## 7. Not built, by design (do not accidentally imply these are real in a pitch)

- Real GSTN, Udyam, DigiLocker, or e-sign integrations.
- Real bank/NPCI payments.
- Meta WhatsApp Cloud API (current WhatsApp skin is a UI simulation).
- Real OCR (document data is pre-extracted specimen JSON, not read live from an image).
- 30-day document auto-deletion (nothing is stored, so there's nothing to delete), partner isolation/attribution, a production-grade propensity model beyond the demo view in `/console`.

## 8. Configuration (names only, never values)

| Variable | Required? | Purpose |
|---|---|---|
| `TOKEN_SECRET` | Required | Signs tokens; app fails closed if missing |
| `DEMO_TODAY` | Required | Fixed "today" for the demo's address-proof recency check |
| `NEXT_PUBLIC_DEMO_MODE` | Required | Shows "Simulated" badges and the demo drawer |
| `GEMINI_API_KEY` | Optional | Enables AI mode; template mode otherwise |
| `GEMINI_MODEL`, `AI_DAILY_CAP` | Optional | Model selection and daily call cap |
| `UPSTASH_REDIS_REST_URL/TOKEN` | Optional | Shared rate-limit store; in-memory fallback if unset |

## 9. What "done" actually requires before presenting

Everything in section 1 marked **BUILT, UNVERIFIED** or **FAILING** must move to **VALIDATED** before any new feature work starts. See `3_PLANNED_NEXT.md`, step 1 of the build order, for the exact commands.
