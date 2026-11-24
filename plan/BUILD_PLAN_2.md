# Accel Sathi — Build Plan 2 (Round 2, single source of truth)

**Replaces** `plan/BUILD_PLAN.md` as the active queue once the human switches to it (T1–T11 stay there as completed history). `plan/1_PROBLEM_AND_SOLUTION.md` (why) and `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` (status) are still live.

This plan was written on 2026-11-24 from the Round 2 judge audit: `docs/audit/JUDGE_SCORECARD.md` (findings R-1 … R-12), `docs/audit/IDEAS.md` (scored ideas) and `docs/audit/WINNING_NARRATIVE.md`. Budget: **12 h left, ~6 h of build, 6 h kept for rehearsal.**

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
| R1 | Signed quote token; `/api/order` recomputes the price (fixes R-1, R-2) | MUST | — | 1.5 h | [ ] |
| R2 | Add-ons from the catalogue + finish Hindi/Punjabi on S2–S5 + honest SLA copy | MUST | — | 1.25 h | [ ] |
| R3 | API hardening: lookup timing, near-match, fixed discount, idempotency body hash, client IP | MUST | R1 | 1 h | [ ] |
| R4 | AI explanation guard (numbers and claims) | SHOULD | — | 0.5 h | [ ] |
| R5 | Verifiable receipt: QR on S3/S5 + `/verify` recompute page | SHOULD | R1 | 1 h | [ ] |
| R6 | What-if drawer on S3 | COULD | R2, R5 | 1.5 h | [ ] |
| R-final | Re-verify everything + update status, demo script and JUDGE_QA | MUST (always last) | everything you built | 1 h | [ ] |

**Cut line:** R1 → R2 → R3 → R-final is the floor (4.75 h). R4 and R5 bring it to ~6.25 h. If you are behind after R3, skip R4 and do R5 (R5 is the visible security moment). **R6 is below the cut**: build it only if R1–R5 are merged with ≥ 2.5 h of build time left. Otherwise it becomes a talking point ("the add-ons already re-run the rules live").

Human-only items (no session needed, ~15 min total, do them any time):
- GitHub → Settings → Branches → protect `main`, require PR review from Code Owners (makes JUDGE_QA Q6 true).
- Try the judge MCP in Claude Desktop once (`plan/MCP_SETUP.md`) and keep a screenshot.
- Confirm which commit production serves (Vercel dashboard → Deployments).

---

## R1 — Signed quote token; `/api/order` recomputes the price — PLAN FIRST

**Why:** Security judge + Engineering judge. Finding **R-1 (Critical)**: `POST /api/order` signs any client-supplied `bundle` (a P05 Biz Fibre 1G order at ₹1/month was signed and shown by `/api/tracker`). Finding **R-2 (High)**: `maskedGstin` is a free string, so "Ramesh Kumar 9876543210" was signed into the token. This is the one finding that loses the security judge outright.

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN_2.md (rules + R1), docs/audit/JUDGE_SCORECARD.md
§4 R-1/R-2, src/server/tokens.ts, src/server/schemas.ts, src/app/api/order/route.ts,
src/app/api/quote/route.ts, src/app/api/advisor/route.ts, src/server/decisionTrace.ts,
src/domain/bundle.ts, src/domain/quote.ts, src/components/journey/Step3Quote.tsx,
src/components/journey/Step5Tracker.tsx, src/app/whatsapp/page.tsx (order call ~l.513),
and tests/server/{orderIdempotency,consoleFeed,channels_parity,server}.test.ts.
Write a plan and wait for go.

0. REPRODUCE FIRST. Add tests/security/orderIntegrity.test.ts. Get a consent token from
   the consent route, then POST /api/order with a bundle whose monthlyTotalInr is 1 and
   whose items say P05 at ₹1. Assert the signed order token's monthlyTotalInr equals the
   catalogue-computed total, NOT 1. Run it and confirm it FAILS before changing code.

1. tokens.ts: add signQuoteToken / verifyQuoteToken (HS256, typ "quote", 2h). Payload:
   { v:1, items:[{id, qty}], monthlyTotalInr, oneTimeSetupInr, contractMonths,
     segment ("micro"|"prof"|"multi"|"mfg"), ruleCodes: string[], maskedGstin?,
     maskedUdyam?, traceId }. No names, no free text. maskedGstin must match
     /^\d{2}•{9}[0-9A-Z]{4}$/ and is derived server-side with maskGstin(), never copied
     from the client.
2. /api/quote and /api/advisor: return quoteToken alongside the existing fields (do not
   remove any field; UI and tests read them). ruleCodes come from the same outcome list
   decisionTrace already logs.
3. /api/order: new body { consentToken, quoteToken, yearly?: boolean, segment? }.
   Verify both tokens. RECOMPUTE: rebuild the bundle in productIds mode from the token's
   items via buildBundle + the catalogue (getProductById), then quote(); the signed
   order uses the recomputed totals. If the recomputed total differs from the token's,
   return 409 QUOTE_STALE (catalogue changed). Never read a price from the request body.
   Drop `bundle`, `maskedGstin` and `maskedUdyam` from OrderRequestSchema (the masks come
   from the quote token). Keep orderDateIso server-side (DEMO_TODAY), not from the body.
   Keep idempotency behaviour exactly as today (R3 adds body binding).
4. Client: Step3Quote keeps the latest quoteToken in journey state (sessionStorage, as
   today) and refreshes it after each add-on toggle; Step5Tracker and /whatsapp send
   quoteToken instead of bundle.
5. Update existing order tests to the new body; list every changed expectation old → new.
6. Add a property-style test: for 20 seeded random profiles (segment, employees 1–30,
   sites 1–4, hasGstin), quote → order; assert order token total === quote().monthlyTotalInr
   and the items match.
7. /docs/api is generated from Zod, so confirm it shows the new order body.
8. Update plan/2 §1 with a new row "Order integrity — VALIDATED (tests …)" and §5 item 3.
```

**DoD:** CHECKS all pass, plus:
```powershell
npx.cmd vitest run tests/security/orderIntegrity.test.ts
npm.cmd run build; npx.cmd playwright test --project="Mobile-390x844"
```
The integrity test must include the ₹1 tamper case (rejected or recomputed), the free-text `maskedGstin` case (not present in the token), the tampered quote token (401), and the property test.

**Resume:** if `signQuoteToken` exists and `tests/security/orderIntegrity.test.ts` passes, continue at step 4 (client). If the client sends `quoteToken`, continue at step 5.

---

## R2 — Add-ons from the catalogue + finish Hindi/Punjabi + honest SLA copy

**Why:** Demo judge + UX judge. Scorecard "ways we lose" #2 and #3. `Step3Quote.tsx:110-135` hard-codes four add-on cards with **wrong IDs and invented prices**: "Static IPv4 /29 +₹300" adds P08 Business Postpaid 599, "Secure Cloud CCTV +₹200" adds P19 Cloud POS, "Backup Failover +₹450" adds P17 Cloud Backup. In Hindi mode, S2 chips, the S3 headings and CTA, and the S4 consent titles are English (screens `docs/audit/screens/hi-03`, `hi-04`, `hi-06`). "2-hour human review", the handoff SLA and `care@accelbusiness.in` are invented copy.

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN_2.md (R2), docs/audit/JUDGE_SCORECARD.md
(Judge 2, Judge 5, R-10), src/components/journey/Step2Advisor.tsx, Step3Quote.tsx,
Step4Kyc.tsx, Step5Tracker.tsx, src/i18n/{en,hi,pa}.json, docs/I18N_REVIEW.md,
src/server/data/catalogue.json, src/domain/kyc.ts (summaryReason for Human review),
src/app/api/handoff/route.ts, and look at docs/audit/screens/hi-*.png and en-04*.png.

1. ADD-ONS FROM DATA. Replace the hard-coded availableAddons array. The add-on list is
   the catalogue products whose slot is one of [static_ip (P11), cctv (P23),
   failover (P09), mobile (P07)], looked up by ID from data the page already receives
   (bundle.ranking / notSelected / held) or from a small server-provided list. The price
   shown is the price the rules will charge (same priceMode "mid" as buildBundle). If
   the client cannot know that without a round trip, show "price after update" and
   let the re-quote show the number. NO hard-coded rupee figure in the component.
   Product names come from the catalogue.
2. After a toggle re-quotes, show one line "Updated by rules: <ruleId list that changed>"
   (diff of held/items between the old and new bundle). This is the visible dynamicity.
3. TRANSLATE every user-visible hard-coded string in Step2Advisor (staff/site/spend chips,
   "Restaurant / Cafe / Food", "Other Business", sub-headings), Step3Quote (headings,
   "Pay annually", CTA "Continue to Smart KYC (Step 4) →", add-on texts), Step4Kyc
   consent purpose titles and Step5Tracker headings into src/i18n/{en,hi,pa}.json. Add
   every new hi/pa string to docs/I18N_REVIEW.md as "pending review". Keep en text
   identical where E2E tests assert it, or update the test and list old → new.
4. HONEST COPY. "within 2 hours" / "2-Hour" → keep the words only together with a
   "Simulated" tag (AGENTS.md); remove care@accelbusiness.in (say "close this tab or tap
   Reset to withdraw; nothing is stored"); make the hi/pa retention note conditional
   ("would be", as en). The template explanation's "5 to 8 business days" must come from
   the tracker's computed range, or be removed.
5. Bottom padding so the sticky CTA never covers the last receipt line (390 and 360 px).
6. Optional, 10 min: on the R_DEP auto-added line add "Failover needs a wired line to
   back up; AirFiber is wireless." (en/hi/pa, listed for review).
```

**DoD:** CHECKS all pass, plus:
```powershell
npx.cmd vitest run tests/components/Step3Quote.test.tsx
npm.cmd run build; npx.cmd playwright test --project="Mobile-390x844" --project="Mobile 360x800"
```
New tests that prove the claim:
- `tests/components/Step3Quote.test.tsx`: every rendered add-on's product ID and name match `catalogue.json`, and the component source contains no `monthlyInr: <number>` literal.
- A unit test that loads `hi.json` and `pa.json` and asserts that every key in `en.json` exists in both (no missing keys).
- E2E (Mobile-390x844, Hindi path): S2 and S3 contain none of the strings "1–2 staff", "Continue to Smart KYC", "ONE TRANSPARENT PRICE".

**Resume:** if `availableAddons` no longer contains numeric literals, step 1 is done. Check `docs/I18N_REVIEW.md` for the new keys to see how far step 3 got.

---

## R3 — API hardening: timing, near-match, discount, idempotency, client IP

**Why:** Security judge. Findings **R-3 (High)**: hits ~6 ms vs misses ~62 ms, so the padding is inverted and JUDGE_QA Q13 is false. **R-4**: near-match on a bad checksum reveals the neighbour's trade name. **R-5**: the client sets `yearlyDiscountPercent` up to 50. **R-7**: the same idempotency key with a different body replays, and a replay skips the consent check. **R-8**: the first `x-forwarded-for` entry is trusted (safe on Vercel, which overwrites XFF; unsafe elsewhere).

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN_2.md (R3), docs/audit/JUDGE_SCORECARD.md §4
R-3..R-8, src/app/api/lookup/{gstin,udyam}/route.ts, src/domain/gstin.ts
(nearMatchCandidates), src/server/ratelimit.ts, src/server/idempotency.ts,
src/app/api/order/route.ts, src/server/schemas.ts (QuoteRequestSchema options),
tests/security/security.test.ts, tests/server/orderIdempotency.test.ts.

1. TIMING. In both lookup routes, measure from request start and pad EVERY branch (hit,
   DID_YOU_MEAN, NOT_VERIFIED, validation failure after rate limit) to a fixed floor
   LOOKUP_FLOOR_MS = 150 plus 0–20 ms random jitter. Put the helper in src/server
   (not src/domain). Test: 15 calls per class (valid, typo, unknown, garbage) against the
   route handler; assert |median(class) − median(other)| < 25 ms and every median ≥ 150.
2. NEAR-MATCH. Only offer a suggestion when the input fails the checksum or format
   (a checksum-valid unknown GSTIN returns NOT_VERIFIED). The suggestion returns the masked
   GSTIN and the trade name's first word only, plus city. Test both.
3. DISCOUNT. Remove yearlyDiscountPercent from the client-controlled options (or clamp to
   the single server constant YEARLY_DISCOUNT_PERCENT = 10 in src/domain/quote.ts).
   Test: sending 50 yields 10.
4. IDEMPOTENCY. Store sha256(canonical JSON of the validated body, excluding nothing)
   with the stored response. Same key + different body → 409 IDEMPOTENCY_KEY_REUSED.
   Verify the consent token BEFORE looking up a replay. Tests: different body → 409;
   replay with invalid consent → 401; exact replay → 200 with Idempotent-Replay: true.
5. CLIENT IP. getClientIp: prefer x-vercel-forwarded-for, then the first x-forwarded-for
   entry, then x-real-ip. Add a comment stating the trust assumption (Vercel overwrites
   XFF; see docs/audit/JUDGE_SCORECARD.md R-8). Unit-test the order of precedence.
6. Update JUDGE_QA Q12 and Q13 text to match the new behaviour (exact numbers from tests).
7. plan/2 §1: Order idempotency row → body-bound; add "Lookup timing — VALIDATED (test)".
```

**DoD:** CHECKS all pass, plus:
```powershell
npx.cmd vitest run tests/security tests/server/orderIdempotency.test.ts
```
The timing test must fail on today's `main` code (run it once before the fix and note the result).

**Resume:** grep for `LOOKUP_FLOOR_MS` (step 1), `IDEMPOTENCY_KEY_REUSED` (step 4) and `x-vercel-forwarded-for` (step 5) to see which steps are done.

---

## R4 — AI explanation guard (numbers and claims)

**Why:** Security judge (AI safety) + Demo judge. In the audit, live Gemini wrote in Hindi that installation would be "immediate and free" (P04 takes 2 days) and "I have chosen this plan", which contradicts "the AI never decides" on screen. The explanation text is not checked against the computed result (R-9).

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN_2.md (R4), src/server/ai.ts
(explainRecommendation, getTemplateExplanation), src/app/api/advisor/route.ts,
tests/server/ai_mock.test.ts.

1. Add src/server/explanationGuard.ts: checkExplanation(text, summary, lang) →
   { ok: true } | { ok: false, reason }. Rules:
   a. Every number in the text (ASCII digits and Devanagari/Gurmukhi digits, with en-IN
      grouping) must be in the allowed set: item monthly prices, quantities, the total,
      the setup fee, contract months, staff, sites, and install days from the bundle.
   b. Banned claims (en/hi/pa lists): free / मुफ्त / ਮੁਫ਼ਤ, immediate / instant / तुरंत /
      ਤੁਰੰਤ, guarantee / गारंटी, "I chose" / "मैंने ... चुना" / "ਮੈਂ ... ਚੁਣਿਆ", discount
      words when no discount applies.
   c. Max 5 sentences, max 600 characters.
2. explainRecommendation: when the guard fails, return the template with
   templateReason "GUARD_<reason>", and logSafe the reason code only (never the text).
3. Prompt tweak: "The rules engine chose this bundle; you only explain it. Do not
   promise speed, discounts or free services."
4. Tests (mock the Gemini client as ai_mock.test.ts does): the Hindi "free and immediate"
   sentence → template; a wrong total "₹1,500" → template; a correct explanation passes;
   Devanagari digits are parsed.
```

**DoD:** CHECKS all pass, plus:
```powershell
npx.cmd vitest run tests/server/explanationGuard.test.ts tests/server/ai_mock.test.ts
```

**Resume:** if `src/server/explanationGuard.ts` exists with passing tests, continue at step 2.

---

## R5 — Verifiable receipt: QR + `/verify` recompute page

**Why:** Security judge + Demo judge. This makes R1 *visible*: "scan the receipt and the server re-runs the same pure rules and says genuine, recomputed, matches". It answers the weak question "prove the client can't change the price", and it is wow moment #2 in `docs/audit/WINNING_NARRATIVE.md`.

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN_2.md (R5), src/server/tokens.ts (quote/order
tokens from R1), src/domain/bundle.ts, src/domain/rules.ts, Step3Quote.tsx,
Step5Tracker.tsx, src/app/trust/page.tsx, mcp/judge-tools.ts, package.json (qrcode).

1. POST /api/verify { token } (Zod, rate limit "lookups", no-store): accepts a quote or
   order token. Verifies the signature and expiry, then RECOMPUTES the bundle from the
   item IDs/quantities with buildBundle + quote() and compares totals and rule codes.
   Returns { genuine: boolean, recomputed: boolean, matches: boolean, items:[{id, name,
   qty, monthlyInr}], monthlyTotalInr, ruleCodes, expiresAt } and nothing else (masked
   IDs only if present). Tampered → genuine:false. Expired → a distinct code.
2. /verify page (mobile-first): paste/scan → three status pills "Genuine signature",
   "Recomputed by rules", "Matches" + the item list + rule codes linking to /trust.
   Token in the URL fragment (#t=...), never the query string, so it is not logged by
   any server.
3. S3 and S5: a small "Verify this price" link + QR (qrcode → data: URL PNG, generated
   client-side; CSP img-src already allows data:) pointing to /verify#t=<token>.
4. Optional (10 min): add verify_receipt to mcp/judge-tools.ts (offline signature check
   is impossible without the secret, so the tool only recomputes and compares the totals; say so).
5. Tests: genuine token → all three true; payload edited (₹1) → genuine:false; a token
   signed for a catalogue total that no longer matches → matches:false; E2E: S3 →
   "Verify this price" → three green pills at 390×844.
6. Add /verify to plan/2 §4 pages and a row in §1.
```

**DoD:** CHECKS all pass, plus:
```powershell
npx.cmd vitest run tests/server/verify.test.ts
npm.cmd run build; npx.cmd playwright test --project="Mobile-390x844"
```

**Resume:** if `/api/verify` exists with passing tests, continue at step 2. If the `/verify` page renders, continue at step 3.

---

## R6 — What-if drawer on S3 — PLAN FIRST (below the cut line)

**Why:** Dynamicity judge priority #2 and Demo judge. Toggle GSTIN / staff / sites / segment and watch the bundle and the rule outcomes change live, with the changed rule highlighted. Build only if R1–R5 are merged and ≥ 2.5 h of build time remain.

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN_2.md (R6), Step3Quote.tsx, /api/quote,
src/domain/rules.ts, src/domain/eligibility.ts. Write a plan and wait for go.

1. A "What if…?" button on S3 opens a bottom sheet (dvh, safe-area, focus-trapped,
   reduced-motion respected) with four controls: GSTIN yes/no, staff (chips), sites
   (chips), business type (chips). Each change calls /api/quote (debounced 300 ms; the
   writes limit of 30/min must not trip in a 60-second demo, so test it).
2. Show: new monthly total, items added/removed, and a list of rule outcomes that flipped
   (ruleId + plain reason), with the flipped rule highlighted. Data comes only from the
   API response (bundle.held, ranking, notSelected), never computed in the client.
3. "Apply" replaces the journey's profile and quote (and its quoteToken from R1);
   "Close" discards. Nothing is stored server-side.
4. Strings in en/hi/pa, listed in docs/I18N_REVIEW.md.
5. Tests: component test that switching GSTIN off moves GST-required products to held
   with R_GSTIN highlighted; E2E at 390×844: open drawer, toggle GSTIN, see R_GSTIN.
```

**DoD:** CHECKS all pass, plus:
```powershell
npm.cmd run build; npx.cmd playwright test --project="Mobile-390x844" --project="Mobile 360x800"
```

**Resume:** if the drawer opens and calls /api/quote, continue at step 2.

---

## R-final — Re-verify everything + update status, demo script and JUDGE_QA

**Why:** All judges. The audit found that docs overclaim (`JUDGE_SCORECARD.md` §6). A judge who catches one false claim discounts every other claim.

**Prompt:**
```
Read CLAUDE.md, AGENTS.md, plan/BUILD_PLAN_2.md (R-final), docs/audit/JUDGE_SCORECARD.md
§5 and §6, docs/audit/WINNING_NARRATIVE.md, plan/2_SOLUTION_BUILT_AND_VALIDATED.md,
docs/DEMO_SCRIPT.md, docs/JUDGE_QA.md, docs/SECURITY.md, README.md,
plan/1_PROBLEM_AND_SOLUTION.md §8–9.

1. Run CHECKS and the full local E2E (all three projects). Record the counts.
2. Re-run the audit red-team script logic as unit/route tests where not already covered
   (₹1 order, free-text mask, timing medians, 409 idempotency, discount clamp) and list
   them with their test names in plan/2 §1.
3. Production: a SMOKE subset only. Tag ≤ 4 E2E tests @prod (home, journey to quote,
   browse, trust) and run them once against BASE_URL. Vercel overwrites
   x-forwarded-for, so do NOT rely on random XFF; never add a rate-limit bypass. Record
   the result honestly.
4. Fix the overclaims listed in JUDGE_SCORECARD.md §6: SECURITY.md header (no "PASSED /
   Zero High/Critical"; real date; the voice wording from plan/1 §9; real test count),
   README badges and "100%" lines, the model name, unsourced 80%/63 million (remove or source),
   "under 10 minutes", JUDGE_QA Q7/Q11/Q13 (match the new code), plan/1 §8 USP 4–5
   (remove "offline-tolerant"; say "survives a reload in the same tab").
5. Re-run every DEMO_SCRIPT price on a local build and update the script with what the
   screen shows (add the Verify beat if R5 shipped, the add-on beat if R2 shipped, the
   What-if beat if R6 shipped). Follow docs/audit/WINNING_NARRATIVE.md beat order.
6. Update plan/2: §1 rows, §6 known issues (close what R1–R6 fixed, keep the rest),
   §7 Not built.
```

**DoD:** CHECKS all pass, plus:
```powershell
npm.cmd run build; npx.cmd playwright test --project="Mobile-390x844" --project="Mobile 360x800" --project="Desktop-1280x800"
$env:BASE_URL="https://accel-sathi-pkwc.vercel.app"; npx.cmd playwright test --project="Mobile-390x844" --grep "@prod"; Remove-Item Env:BASE_URL
Select-String -Path README.md,docs\SECURITY.md,docs\JUDGE_QA.md -Pattern "100%","Zero High","zero voice","142-test","40/40","Gemini 2.0"
```
The last command must print nothing.

**Resume:** check which of steps 4–6 are reflected in `git diff main --stat`; continue from the first file not yet changed.

---

## What changed and why (versus BUILD_PLAN.md)

- **Order integrity first.** T1–T11 hardened the plumbing (body limits, CSP, tokens), but the audit showed the order route signs a client-supplied price. A security-first jury ranks by its worst finding, so R1 comes before anything visible.
- **Fix before flourish.** The most visible dynamic control (add-ons) was wired to the wrong products, and Hindi mode was half English. R2 makes what already exists true before adding the what-if drawer (R6, below the cut).
- **Make security visible.** R5 (`/verify`) reuses R1's token, so the fix doubles as a demo moment.
- **Rejected:** offline PWA (risk to a working demo), Marathi (no reviewer; Hindi not finished), hash-chain log and reviewer console (new stored state). See `docs/audit/IDEAS.md`.
