# Accel Sathi — Build Plan (single source of truth)

**Replaces** the build order in `3_PLANNED_NEXT.md` §12, the task queue in `4_TECH_UPGRADE.md`, and the loop in `0_WORKFLOW.md`. Those files remain useful background reading only. `plan/1_PROBLEM_AND_SOLUTION.md` (why) and `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` (status) are still live.

This plan was written after reading the actual code on 2026-11-24. Where it departs from the earlier plan, the reason is in the "What changed and why" section at the bottom.

---

## Rules for the agent (Claude Code)

1. **One task per session, in queue order.** Find the first unchecked task whose dependencies are all checked. If an earlier task is unchecked, do that one, not a later one.
2. **Start from an up-to-date `main`.** If the previous task's `task/*` branch exists and is not merged into `main`, stop and tell the human. Never merge to `main` yourself.
3. **Work on a branch:** `git switch -c task/<ID>-<short-name>` from `main`. Commit there.
4. Use the task's **Prompt** as your instructions. For tasks marked **PLAN FIRST**, write the plan, show it, and wait for the human's "go" before editing code.
5. Run the task's **Definition of Done (DoD)** commands, all of them, in PowerShell syntax as written. Paste the summary lines of each result into your final report.
6. **All green:** tick the task's box in the queue table below, update `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` as the task says, and commit everything together with the message `Complete <ID>: <task name>`.
7. **Anything red:** stop. Don't tick the box. Don't start another task. Commit the partial work on the branch with `WIP <ID>: <what's left>` and report the failing command, its output, and what you changed.
8. **Never** delete, skip or `.only` an existing test to make a run pass. If a test is genuinely wrong (for example, it asserts old copy or old prices that this task intentionally changed), change it and list every changed expectation in the report as `old → new`.
9. Never invent a number. Every figure in UI, docs or tests comes from running code or from `src/data/aggregates.json`.
10. `AGENTS.md` overrides anything here.

### Standard checks (referred to as CHECKS below)

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run check:secrets
```

`check:secrets` scans `.next`, so it must run after `build`.

---

## Task queue

| ID | Task | Tier | Depends on | Est. | Status |
|---|---|---|---|---|---|
| T1 | Gate zero: secret scanner + E2E on mobile | MUST | — | 1–2 h | [x] |
| T2 | Fix bundle selection with TOPSIS ranking | MUST | T1 | 2–3 h | [x] |
| T3 | "Why this one" receipt + segment spend context | MUST | T2 | 1–2 h | [ ] |
| T4 | Rule registry, RuleOutcome, import boundary, decision trace | MUST | T1 | 2–3 h | [ ] |
| T5 | Deploy checkpoint + production smoke test | MUST | T2, T3, T4 | 0.5–1 h | [ ] |
| T6 | GST-free quick browse (`/browse`) | SHOULD | T4 | 1–2 h | [ ] |
| T7 | Live demand signal: popularity + live `/console` feed | SHOULD | T2 | 2 h | [ ] |
| T8 | Idempotency-Key on `/api/order` | SHOULD | T7 | 1 h | [ ] |
| T9 | Judge-facing MCP server (local, read-only) | COULD | T4 | 1.5 h | [ ] |
| T10 | `/docs/api` generated from Zod | COULD | T4 | 1 h | [ ] |
| T11 | Final verification + docs sync | MUST (always last) | everything you built | 1 h | [ ] |

The estimates are rough, for one person supervising. **Cut line:** if time is short, build T1–T5 and then T11. The SHOULD and COULD rows become roadmap talking points.

---

## T1 — Gate zero

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN.md (rules + T1), scripts/check-secrets.mjs,
playwright.config.ts and e2e/.

1. scripts/check-secrets.mjs: the UPSTASH_TOKEN long-token pattern false-positives on
   git-tracked docs/lighthouse-*.json (base64 screenshots). Exclude ONLY files matching
   docs/lighthouse-*.json from ONLY that pattern. They must still be scanned for the
   GEMINI_API_KEY pattern. Don't loosen anything else.
2. Run npm.cmd run build, then:
     npx.cmd playwright test --project="Mobile-390x844" --project="Mobile 360x800"
   Fix real failures in app code. If a test asserts something this repo intentionally
   changed, fix the test and list it as old → new. Then run --project="Desktop-1280x800".
3. Run CHECKS.
4. In plan/2_SOLUTION_BUILT_AND_VALIDATED.md section 1, set E2E and Secret scanner to
   VALIDATED with the real pass counts and today's date. Update the unit-test count if it
   changed.
```

**DoD:** CHECKS all pass, plus:
```powershell
npx.cmd playwright test --project="Mobile-390x844" --project="Mobile 360x800" --project="Desktop-1280x800"
```

**Resume:** run `npm.cmd run check:secrets` first. If it passes, step 1 is done, so continue with E2E.

---

## T2 — Fix bundle selection with TOPSIS ranking — PLAN FIRST

**Why this is the top task:** in category mode, `buildBundle` includes *every* eligible product in the requested categories. A tier-2, 5-person, no-GSTIN micro-retail profile asking for `["Connectivity"]` currently gets P01, P02, P04 (three broadband plans), P07 and P08 (two postpaid plans), P09 and P11, at ₹9,786/month. The segment's typical spend in `aggregates.json` is ₹2,505, and a `prof` profile gets the identical bundle. That defeats both the "one transparent price" claim and the "dynamicity" claim.

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN.md (T2), src/domain/bundle.ts,
src/domain/eligibility.ts, src/domain/catalogue.ts, src/server/data/catalogue.json,
scripts/build-data.ts, scripts/compute-bundle-results.ts, tests/domain/bundle.test.ts,
src/app/api/advisor/route.ts and src/app/api/quote/route.ts. Write a plan and wait for go.

0. REPRODUCE FIRST. Add a failing test in tests/domain/bundle.test.ts: profile
   {cityTier:2, employeeCount:5, numSites:1, hasGstin:false, gstinStatus:null,
   segment:"micro"}, needs {categories:["Connectivity"]}. Assert at most one product per
   slot (step 1). Run it and confirm it fails before fixing anything.

1. SLOTS AS DATA. Add a "slot" string to every product in src/server/data/catalogue.json,
   to the Product type, and to parseCatalogue (default: the productId, so an unknown
   product stays standalone). If scripts/build-data.ts regenerates catalogue.json, add the
   slot there too so it isn't lost. Mapping:
     broadband: P01 P02 P03 P04 P05 P06 | mobile: P07 P08 | failover: P09 | sdwan: P10
     static_ip: P11 | telephony: P12 | tollfree: P13 | sms: P14 | whatsapp: P15
     email: P16 | backup: P17 | website: P18 | pos: P19 | endpoint: P20 | firewall: P21
     wifi: P22 | cctv: P23 | iot: P24 | fleet: P25

2. NEW src/domain/ranking.ts — pure, synchronous, imports only types from ./catalogue.
   export const TOPSIS_WEIGHTS = { price: 0.35, segmentFit: 0.30, installSpeed: 0.20,
     popularity: 0.15 } as const;   // must sum to 1 (test it)
   Criteria per alternative:
     price        COST    unit monthly price x quantity (same quantity logic as bundle.ts)
     segmentFit   BENEFIT 1 if product.targetSegments includes profile.segment, else 0
     installSpeed COST    product.typicalInstallDays   (ties to the 17.6-day L5 leak)
     popularity   BENEFIT popularity[productId] ?? 0   (passed in; no Redis import here)
   Method: vector normalisation; weighted matrix; ideal / anti-ideal per criterion;
   closeness = d- / (d+ + d-). Edge cases: a column whose norm is 0 contributes 0 for
   everyone; a single alternative gets closeness 1; if d+ + d- is 0 for an alternative,
   closeness 0.5. Sort by closeness desc, then productId asc (deterministic).
   Return, per alternative: { productId, closeness, rank, breakdown: { [criterion]:
   { raw, weighted } } }.

3. bundle.ts, CATEGORY MODE ONLY (recipeName and explicit productIds are unchanged —
   an explicit choice wins):
   - Eligibility runs exactly as today. Never touch evaluate()'s logic.
   - Group eligible candidates by slot.
   - Slot with 2+ eligible products: keep only the TOPSIS #1.
   - Slot with 1 product: keep it only if profile.segment is missing or the product
     targets that segment. Otherwise put it in a new notSelected list.
   - Add optional fields to BundleResult (existing consumers must not break):
       ranking?: Record<string, RankedAlternative[]>   // keyed by slot
       notSelected?: { productId; productName; reason }[]
   - BundleOptions gets optional popularity?: Record<string, number>.
   - Replace the generic item.reason with a deterministic sentence built from the
     breakdown, e.g. "Best of 3 broadband options for micro retail: lowest price among
     segment matches, 2-day install". No AI.
   - Dependency auto-addition (requires_one_of) must still work afterwards.

4. TESTS — tests/domain/ranking.test.ts with this hand-computed matrix (weights as above):
     A: price 1000, segmentFit 1, installSpeed 5, popularity 10
     B: price 2000, segmentFit 1, installSpeed 3, popularity 30
     C: price 1500, segmentFit 0, installSpeed 7, popularity 20
   Expected closeness: A 0.7343, B 0.6517, C 0.2399 (toBeCloseTo(x, 3)); order A, B, C.
   Plus: weights sum to 1; single alternative → 1; all-identical → 0.5 with productId
   tiebreak; zero column doesn't produce NaN.
   Bundle tests, hand-computed from the real catalogue (popularity all 0):
     micro, Connectivity → broadband P04 (closeness 1.0 vs P01 0.7338, P02 0.0) and
       mobile P07; no P08; no P09; no P11; exactly one item per slot.
     prof, hasGstin true / Active, same everything else → includes P09 and P11, so the
       micro and prof bundles differ.
   If your computed results disagree with these, show the arithmetic in the report.
   Don't silently re-fit the test.

5. Fix any older test whose totals changed (report as old → new). Re-run
   scripts/compute-bundle-results.ts (npx.cmd tsx ...) if it regenerates
   docs/BUNDLE_RESULTS.md, and commit the regenerated file.

6. Update plan/2_SOLUTION_BUILT_AND_VALIDATED.md: add a "Ranking" row (VALIDATED, test
   names) and note that bundle prices changed, so deck prices must be re-reconciled.
```

**DoD:** CHECKS, plus `npm.cmd test -- ranking bundle`.

**Resume:** does `src/domain/ranking.ts` exist with passing tests? If yes, continue at step 3. Does catalogue.json have `slot` on all 25 products? If yes, skip step 1.

---

## T3 — "Why this one" receipt + segment spend context

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN.md (T3), src/components/journey/Step3Quote.tsx,
src/components/ui/ReceiptCard.tsx, src/i18n/*.json, src/lib/i18n.ts and
src/data/aggregates.json (segmentTable).

1. In the S3 receipt, for each item that won a slot with 2+ options, add a collapsible
   "Why this one?" row (44 px tap target, keyboard accessible) showing the other options
   in that slot with their raw price, install days and segment fit, plus the winner's
   closeness score. All numbers come from bundle.ranking. No AI in this row.
2. Show a "Not picked for your business type" list from bundle.notSelected, each with a
   reason and a note that it can still be added.
3. One context line above the total: "Typical monthly spend for <segment> businesses:
   ₹X (from our 5,000-lead audit)". X is segmentTable.avgMonthlyBundleInr. Mapping:
   micro→"Micro retail & services", prof→"Professional offices",
   multi→"Small multi-site businesses", mfg→"Small manufacturers". Format en-IN.
4. All new strings go in en/hi/pa and are appended to docs/I18N_REVIEW.md for human
   review.
5. Add a Testing Library test that renders the receipt with a fixture bundle and asserts
   the "Why this one?" content and the spend line.
6. Mobile check: no horizontal scroll at 360 px. Run
   npx.cmd playwright test --project="Mobile 360x800" after npm.cmd run build.
7. Update plan/2_SOLUTION_BUILT_AND_VALIDATED.md.
```

**DoD:** CHECKS, plus `npx.cmd playwright test --project="Mobile 360x800"`.

---

## T4 — Rule registry, RuleOutcome, import boundary, decision trace — PLAN FIRST

The boundary is enforced **in place** on `src/domain/`. The code is not moved to `packages/policy-core` (see "What changed and why").

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN.md (T4), plan/1_PROBLEM_AND_SOLUTION.md §6,
src/domain/*.ts, eslint.config.mjs, src/server/routeHandler.ts, src/server/logSafe.ts,
src/app/trust/page.tsx and tests/domain/eligibility.test.ts. Plan, then wait for go.

1. NEW src/domain/rules.ts with RULE_REGISTRY: one entry per rule —
   { id, version: "1.0.0", title, checks, basis, kind: "eligibility" | "kyc" }.
   Eligibility: R_TIER, R_EMP, R_SITES, R_GSTIN, R_DEP, R_TERM. Also register the rule /
   check IDs kyc.ts already emits (read it; don't change KYC logic). "basis" text comes
   from plan/1_PROBLEM_AND_SOLUTION.md §6 and stays marked illustrative.
2. Refactor eligibility.evaluate() so each rule is a function in the registry and
   evaluate() iterates the registry instead of inline blocks. Output must be identical:
   every existing eligibility test passes WITHOUT modification.
3. Additively extend EligibilityReason with ruleVersion and
   decision: "eligible" | "excluded" | "needs_review" (from passed). Keep `passed`.
   Tests: every emitted ruleId exists in RULE_REGISTRY and every eligibility registry
   entry is emitted at least once; one eligible + one excluded case asserting
   decision + ruleId per rule; a needs_review case from KYC.
4. ESLint boundary in eslint.config.mjs, for files src/domain/**:
   no-restricted-imports: @google/genai, @upstash/*, stripe, @modelcontextprotocol/*,
   next, next/*, react, react-dom, server-only, @/server/*, any ../server path, node:*,
   fs; no-restricted-syntax: MemberExpression on `process` (bans process.env).
   If an existing domain file already violates this (check voice.ts and flow.ts), move
   that file out of src/domain and say so — never weaken the rule.
   Test (vitest, tests/security/boundary.test.ts): use the ESLint Node API
   (new ESLint().lintText(code, { filePath: "src/domain/__probe.ts" })) and assert an
   error for an @google/genai import AND for process.env, and no error for a clean file.
5. .github/CODEOWNERS: "/src/domain/ @<owner>". Get the owner from git remote get-url
   origin. If you can't, leave a TODO line and tell me.
6. Decision trace: validateRequest() creates traceId = crypto.randomUUID() and returns
   it. /api/advisor, /api/quote and /api/kyc/evaluate call a new
   logSafe.decision({ traceId, route, outcomes: [{ ruleId, ruleVersion, productId,
   decision }] }) — codes only, no reason text, no profile values, no identifiers. Return
   the traceId in an x-trace-id response header and show its first 8 chars in small text
   on the S3 receipt ("Decision trace"). Test that the decision log line contains no
   GSTIN-like string and no body fields.
7. /trust: add (a) a table rendered FROM RULE_REGISTRY at build time, labelled
   "Generated from the running rule registry", and (b) a compact STRIDE threat-model
   table using the controls in 3_PLANNED_NEXT.md §4 that are actually built. Mark
   unbuilt ones "Roadmap". New strings go in en/hi/pa and I18N_REVIEW.md.
8. Update plan/2_SOLUTION_BUILT_AND_VALIDATED.md sections 4–5.
```

**DoD:** CHECKS, plus `npm.cmd test -- eligibility boundary rules`.

---

## T5 — Deploy checkpoint + production smoke test

**Human first:** push `main`. Confirm Vercel env vars (see `plan/HUMAN_CHECKLIST.md`), wait for the deploy to go green, and note the production URL.

**Prompt:**
```
Read plan/BUILD_PLAN.md (T5). The human will give you the production URL.
1. If the Vercel MCP is connected, confirm the latest deployment is READY and show any
   build warnings. If it isn't connected, skip this step and say so.
2. Run E2E against production:
     $env:BASE_URL="<url>"; npx.cmd playwright test --project="Mobile-390x844"
3. Fetch <url>/api/health and report the result (no secrets).
4. Record the URL, date and pass counts in plan/2_SOLUTION_BUILT_AND_VALIDATED.md
   section 1 ("Production"). No code changes in this task unless a production-only
   failure needs a fix; if one does, fix it and re-run.
```

**DoD:** production E2E on the mobile project passes, and health returns ok.

---

## T6 — GST-free quick browse (`/browse`)

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN.md (T6), src/domain/rules.ts,
src/app/page.tsx, src/app/journey/page.tsx, Step2Advisor.tsx and Step3Quote.tsx.

1. /browse as a SERVER component. Read the catalogue via src/server/data, filter with
   the R_GSTIN rule function from RULE_REGISTRY using hasGstin:false (no other profile
   fields), and render the products where it is eligible. No product-ID list anywhere.
   No new API route, so no new public endpoint.
2. A toggle with computed text — "Show all {total} · {n} need a GSTIN" (never a
   hard-coded number) — reveals the rest, each tagged with R_GSTIN's own reason text.
3. "Browse without the form" link on the landing page.
4. Picking a product carries it into the existing journey: S1 still runs (GSTIN
   optional); S2 shows "You picked <name>"; S3 quotes with needs.productIds including it
   (dependency auto-add still applies). Use the journey's existing sessionStorage state.
5. Tests: the split equals what R_GSTIN computes on the catalogue (currently 15/25 —
   assert against computed values, not literals); toggle reveals exactly the rest; one
   mobile E2E: browse → pick → reach S3 with that product on the receipt.
6. i18n en/hi/pa + I18N_REVIEW.md. Update plan/2_SOLUTION_BUILT_AND_VALIDATED.md (F29).
```

**DoD:** CHECKS, plus `npx.cmd playwright test --project="Mobile-390x844" -g browse`.

---

## T7 — Live demand signal: popularity + live `/console` feed — PLAN FIRST

This uses polling of a Redis list, not pub/sub with server-sent events (see "What changed and why").

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN.md (T7), src/server/ratelimit.ts,
src/app/api/order/route.ts, src/app/console/page.tsx and src/domain/ranking.ts.

1. NEW src/server/demandSignal.ts (server-only):
   - DemandEvent Zod schema, .strict(): { segment: enum micro|prof|multi|mfg,
     productIds: string[] (P\d\d only), ts: ISO string }. Nothing else, ever.
   - recordOrder(event): with Upstash env → ZINCRBY sathi:pop:<segment> 1 <productId>
     per product; LPUSH sathi:feed <json>; LTRIM sathi:feed 0 49; EXPIRE 7 days.
     Without env → in-memory equivalent. Errors are swallowed and logged via logSafe;
     an order must never fail because of this.
   - getPopularity(segment) → Record<productId, number> (empty on error).
   - getFeed(limit=20) → DemandEvent[].
2. Emit from /api/order after a successful order (server-side; no new client-callable
   write endpoint). Build the event from the order's segment + product IDs only.
3. /api/advisor and /api/quote pass getPopularity(segment) into buildBundle's
   popularity option.
4. GET /api/console/feed: new rate-limit category "feed" (30/min), no-store, returns
   getFeed(20).
5. /console: a "Live now" panel at the top. Poll every 5 s, pause when the tab is
   hidden, highlight new rows, label "Orders from this demo deployment — synthetic data".
   On fetch error, show a quiet "Live feed paused" note and keep the synthetic queue. No
   error screen.
6. SECURITY TEST (tests/security/demandSignal.test.ts): a payload with extra keys
   (gstin, tradeName, legalName, phone, email, signatoryId, pan, city, ip) is REJECTED
   by the schema; a serialised stored event has exactly the allowlisted keys and matches
   no GSTIN regex. It must fail loudly if someone widens the schema.
7. Tests: popularity round trip (in-memory), ranking changes when popularity differs,
   feed endpoint shape, rate limit.
8. Add a short "What the live feed contains" note on /trust. i18n en/hi/pa. Update
   plan/2_SOLUTION_BUILT_AND_VALIDATED.md (note: production needs the UPSTASH env vars,
   because in-memory state is per serverless instance).
```

**DoD:** CHECKS, plus `npm.cmd test -- demandSignal console`.

---

## T8 — Idempotency-Key on `/api/order`

**Prompt:**
```
Read plan/BUILD_PLAN.md (T8), src/app/api/order/route.ts, the component that calls it,
and src/server/demandSignal.ts.
1. Accept an Idempotency-Key header (UUID v4, Zod-validated; 400 if malformed).
   Store sha256(key) → order response for 2 hours (Upstash if configured, else
   in-memory). A repeat key returns the stored response with Idempotent-Replay: true and
   does NOT emit a second demand event.
2. Client: generate crypto.randomUUID() once per order attempt, keep it in
   sessionStorage, and reuse it on retry. Clear it after success.
3. Tests: same key → same orderId, one demand event; different keys → different orders;
   malformed key → 400.
4. Update plan/2_SOLUTION_BUILT_AND_VALIDATED.md.
```

**DoD:** CHECKS, plus `npm.cmd test -- order`.

---

## T9 — Judge-facing MCP server (local, read-only)

The human approves the one new dev dependency, `@modelcontextprotocol/sdk`, when Claude Code asks.

**Prompt:**
```
Read plan/BUILD_PLAN.md (T9), src/domain/rules.ts, ranking.ts, bundle.ts and
src/data/aggregates.json. Check the @modelcontextprotocol/sdk docs for the current
stdio server API before writing code.
1. mcp/judge-server.ts — stdio MCP server, read-only, run with
   npx.cmd tsx mcp/judge-server.ts. Tools:
   list_rules() → RULE_REGISTRY
   explain_rule(id) → one entry
   build_quote(profile, categories) → bundle incl. ranking breakdown (synthetic profile
     fields only; reject any string matching a GSTIN/phone/PAN pattern)
   leak_data() → funnel + avoidableLeaks from aggregates.json
   project_status() → plan/2_SOLUTION_BUILT_AND_VALIDATED.md section 1 as text
   It imports src/domain (allowed). The T4 lint rule already stops src/domain from
   importing mcp/; add a test asserting that.
2. Keep the tool logic in plain exported functions and unit-test them.
3. Add plan/MCP_SETUP.md with the Claude Desktop config for Windows:
   { "mcpServers": { "accel-sathi-judge": { "command": "cmd", "args": ["/c", "npx",
   "tsx", "C:\\dev\\accel-sathi\\mcp\\judge-server.ts"] } } }
4. Exclude mcp/ from the Next build if needed. Update plan/2_SOLUTION_BUILT_AND_VALIDATED.md.
```

**DoD:** CHECKS, plus `npm.cmd test -- judge`.

---

## T10 — `/docs/api` generated from Zod

**Prompt:**
```
Read plan/BUILD_PLAN.md (T10) and every src/app/api/**/route.ts.
1. Move each route's request schema into src/server/schemas.ts and import it back.
   Next route files may only export HTTP handlers and config.
2. /docs/api: a server-rendered, read-only page that lists each route and method and
   renders z.toJSONSchema(schema) (built into zod v4; no new dependency) as formatted
   JSON. Examples use only obvious placeholders such as "DEMO-GSTIN-PLACEHOLDER" and
   "Demo Traders".
3. Test: the rendered output contains no string matching the GSTIN regex, a 10-digit
   phone, or a PAN pattern.
```

**DoD:** CHECKS, plus a manual load of `/docs/api` with a clean console (the human confirms).

---

## T11 — Final verification + docs sync

**Prompt:**
```
Read every file in plan/ and docs/DEMO_SCRIPT.md, docs/JUDGE_QA.md, docs/INTERVIEW_QA.md.
1. Run CHECKS and E2E on Mobile-390x844, Mobile 360x800 and Desktop-1280x800, locally
   and (if BASE_URL is given) against production.
2. Rewrite plan/2_SOLUTION_BUILT_AND_VALIDATED.md so every line is VALIDATED, BUILT
   (unverified) or SIMULATED, matching what the commands just showed. Remove claims for
   anything not built.
3. docs/DEMO_SCRIPT.md: add the beats for what was actually built (the micro vs prof
   contrast from T2/T3, /trust registry, live /console, /browse). Use only prices the
   site computes now.
4. docs/JUDGE_QA.md: add Q&A for TOPSIS (weights, why these criteria), the rule
   registry + lint boundary, what the live feed stores, and why no database.
5. List anything the human must still do (see plan/HUMAN_CHECKLIST.md).
```

**DoD:** all commands green, and the human has read the updated status file.

---

## What changed and why (versus 3_PLANNED_NEXT and 4_TECH_UPGRADE)

| Earlier plan | Now | Reason |
|---|---|---|
| Move domain into `packages/policy-core` monorepo | Enforce the boundary **in place** on `src/domain/` (lint + test + CODEOWNERS) | Same guarantee a judge can verify. Avoids rewriting imports in 18 test files plus Next workspace transpile config right before the demo. |
| TOPSIS criterion "GST friction" | Replaced by **install speed** | Eligibility already removes GSTIN-required products, so the column would be constant and do nothing. Install speed ties to the 17.6-day L5 leak. |
| Separate Step-4 popularity formula **and** TOPSIS | One ranking (TOPSIS); popularity is one input | Avoids two competing rankers. |
| TOPSIS as a re-sort of an existing list | TOPSIS **picks one product per slot** | The code had no ranking to replace; the real bug was bundling every eligible product. |
| "Add segmentHint" | Already exists (`profile.segment`) | Found in `/api/advisor`. |
| Redis pub/sub + SSE | Redis list + 5 s polling | Vercel functions cap long-lived connections; it looks the same on screen. |
| Cloudflare Turnstile | Dropped | Needs Cloudflare's third-party script, which AGENTS.md bans and the nonce CSP blocks. Rate limits + AI_DAILY_CAP already protect the quota. |
| Stripe Checkout | Dropped | Payment is simulated UPI by design; a foreign off-site checkout weakens the India-first story. |
| tRPC + TanStack Query, XState | Dropped | Invisible to judges, and they rewire the exact screens you demo. |
| zod-to-openapi | zod v4 built-in `z.toJSONSchema` | No new dependency. |
| Windows `npm.cmd test -- --run x` | `npm.cmd test -- x` | `npm test` is already `vitest run`. |
