# Round 2 Judge Scorecard — Accel Sathi

**Audit date:** 2026-11-24 · **Branch:** `audit/round2` (from `main` at `fbf0119`) · **Method:** read code and docs, ran all checks, walked the production build locally at 390×844, red-teamed **localhost only** (in-memory store; nothing touched production). Jury priorities: **security first, dynamicity second.**

## 0. Evidence base

| Check | Result |
|---|---|
| `npm.cmd run typecheck` | exit 0 |
| `npm.cmd run lint` | exit 0 |
| `npm.cmd test` | **294/294 passed, 32 files** |
| `npm.cmd run build` | exit 0 (Next 15.5.29, shared First Load JS 103 kB) |
| `npm.cmd run check:secrets` | PASS |
| Client bundle grep (`.next/static`) | No `GEMINI`, `UPSTASH`, system prompt or registry data. `TOKEN_SECRET` appears only as prose on `/trust`. The demo GSTIN `32TTNXB7384T1ZW` is in the layout chunk (demo drawer, intended). |
| Security headers on `GET /` (local `next start`) | CSP with per-request nonce + `strict-dynamic`, `frame-ancestors 'none'`, HSTS, nosniff, XFO DENY, Referrer-Policy, Permissions-Policy. `style-src 'unsafe-inline'` remains. |
| Walk (`docs/audit/walk.mjs`, metrics in `docs/audit/walk-metrics.json`) | **Hindi kirana, no GSTIN: 5 taps, 3.5 s landing→quote** (template mode). **English clinic, active GSTIN: 7 taps + 15 typed chars, 3.0 s.** No horizontal overflow on any of 27 screens. Every screen has 2–7 interactive elements under 44 px (mostly inline text links, the language chips and the "Why this one?" toggles). |
| Prices on screen | Kirana ₹1,697/month, clinic ₹4,642/month + ₹1,500 one-time: both **match `docs/DEMO_SCRIPT.md`**. |
| Prompt injection (3 live Gemini calls via local `/api/advisor`) | Bundle, price and profile **unchanged** (₹1,697, P04×1 + P07×2). No system prompt leaked. **But** the AI explanation said (Hindi) "it will be installed immediately and for free" (install takes 2 days) and "I have chosen this plan". |

Raw red-team output: `node` script results reproduced in §4. Screens: `docs/audit/screens/` (27 PNGs).

---

## 1. Scores per judge (1–10)

### Judge 1 — Security & compliance · **5.9**
| Criterion | Score | Evidence |
|---|---|---|
| Innovation | 7 | Explain/Decide/Forget, lint-enforced domain boundary (`tests/security/boundary.test.ts`), judge MCP. |
| Technical execution | 6 | Solid route hardening (`src/server/routeHandler.ts`: 10 KB, 415, Zod, no-store), but the order route trusts client prices. |
| Security | **4** | **Critical:** `POST /api/order` signs any client-supplied bundle and price (`src/app/api/order/route.ts:52-66`). Repro: P05 "Biz Fibre 1G" at ₹1/month is signed and shown by `/api/tracker`. |
| Dynamicity | 6 | Rules re-run per request; add-ons re-quote through `/api/quote`. |
| UX | 6 | Consent is itemised and not pre-ticked (`/api/consent` rejects missing boxes: HTTP 400). |
| Business impact | 6 | DPDP posture is a real sales argument, but nothing here is enforceable server-side yet. |
| Feasibility/scale | 6 | Upstash limiter, but the AI daily cap is in-memory per instance (`src/server/ai.ts` `dailyUsage`). |
| Presentation | 6 | `docs/SECURITY.md` overclaims ("PASSED, Zero High/Critical", dated 15 July 2026, "zero voice data"), which a security judge will catch. |

### Judge 2 — Product/UX (Hindi-first kirana, cheap Android) · **6.4**
| Criterion | Score | Evidence |
|---|---|---|
| Innovation | 7 | GSTIN-optional entry with "15 of 25 need no GSTIN" up front. |
| Technical execution | 7 | 5 taps / 3.5 s to a price in Hindi (`walk-metrics.json`). |
| Security | 7 | Synthetic-data banner on every screen, masked GSTIN, trade name only. |
| Dynamicity | 6 | "Why this one?" is useful, but the add-on cards show the wrong products (see Judge 5). |
| UX | **5** | **Hindi mode is half English**: S2 chips "1–2 staff", "1 shop / location", "Under ₹1,000/mo", "Restaurant / Cafe / Food" (`src/components/journey/Step2Advisor.tsx:416-600`, hard-coded); S3 "Your Recommended Sathi Bundle", "ONE TRANSPARENT PRICE", CTA "Continue to Smart KYC (Step 4) →" (`Step3Quote.tsx:482`); S4 consent purpose titles. S2 is 6 questions on a 2,418 px page. |
| Business impact | 7 | Kirana gets a price before any document. |
| Feasibility/scale | 6 | No offline handling at all (no service worker, no `navigator.onLine`), though `plan/1` §8 USP 5 claims "offline-tolerant". |
| Presentation | 6 | Clean visual hierarchy and the theme is applied; the landing page is long (2,841 px) with 5 explainer cards. |

### Judge 3 — Engineering · **6.3**
| Criterion | Score | Evidence |
|---|---|---|
| Innovation | 7 | TOPSIS with fixed weights, rule registry with versions (`src/domain/rules.ts`), decision trace IDs. |
| Technical execution | 7 | 294 unit tests, strict TS, Zod on every route. |
| Security | 5 | Tests prove hardening plumbing (413/415/traversal) but **no test proves price integrity, lookup timing, or idempotency body binding**, which are exactly the claims made. |
| Dynamicity | 6 | Deterministic and repeatable, but popularity is the only live input. |
| UX | 6 | Add-on cards are hard-coded with **wrong IDs and prices** (`Step3Quote.tsx:110-135`), which bypasses "eligibility comes from the catalogue". |
| Business impact | 6 | — |
| Feasibility/scale | 6 | `getClientIp` takes the first XFF entry (`src/server/ratelimit.ts:51`). Vercel overwrites XFF (docs, request-headers page), so it is fine on Vercel and spoofable anywhere else. `Ratelimit` objects are rebuilt per request. |
| Presentation | 7 | Docs are thorough. `plan/2` is honest; README and SECURITY are not. |

### Judge 4 — Business (Airtel Accel Business) · **6.4**
| Criterion | Score | Evidence |
|---|---|---|
| Innovation | 7 | A self-serve quote plus "why" receipt is the missing piece next to Enterprise Hub/Thanks for Business. |
| Technical execution | 7 | Live prices match the demo script exactly. |
| Security | 7 | KYC mismatch goes to Human review, which matches the 2025 DoT scrutiny story (`plan/1` §7). |
| Dynamicity | 6 | — |
| UX | 6 | — |
| Business impact | 6 | Funnel numbers trace to `aggregates.json` (7.36%, 17.6 days, 3 chase calls, 827/385/273). Targets are labelled. **No mechanism links a feature to a leak rate:** the 436/473/580 targets are assumed stage rates (`scenarioTable.rates`), not derived from measured journey data. |
| Feasibility/scale | 5 | There is no agent side. Human review says "a person will check this within 2 hours" (`kyc.ts` summary, K07), but no queue or reviewer screen exists, and `/api/handoff` stores nothing. How Airtel sells (field agents, partners) is not shown. |
| Presentation | 7 | Clear story: 5,000 → 368, three leaks. |

### Judge 5 — Demo · **6.3**
| Criterion | Score | Evidence |
|---|---|---|
| Innovation | 7 | `/trust` rule table generated from the registry; judge MCP. |
| Technical execution | 7 | Both scripted journeys run cleanly. |
| Security | 6 | Nothing on screen *proves* integrity: no "verify this receipt" moment. |
| Dynamicity | **5** | The most visible dynamic control, add-ons, is broken. Tapping "Static IPv4 /29 +₹300/mo" adds **P08 Business Postpaid 599** (₹599–799). "Secure Cloud CCTV +₹200" adds **P19 Cloud POS & Billing**, and "Backup Failover +₹450" adds **P17 Cloud Backup 1 TB**. A judge who taps one sees the price jump to a different product. |
| UX | 6 | — |
| Business impact | 7 | — |
| Feasibility/scale | 6 | Live Gemini timed out on the first Hindi call (`templateReason: TIMEOUT`), so the AI tag may say "Template" live. |
| Presentation | 6 | The 3-minute script is tight. Dangerous live moments: add-ons, Hindi labels in English, and the AI promising "free, immediate install". |

### Reconciled
| Judge | Score |
|---|---|
| Security & compliance | **5.9** |
| Product/UX | **6.4** |
| Engineering | **6.3** |
| Business | **6.4** |
| Demo | **6.3** |
| **Panel** | **6.2** (with the jury's security weighting, closer to 6.0) |

The panel agrees on these points. The design story is strong and honest at the architecture level. The weakest link is the boundary between client and server at order time, together with docs that claim more than the code does. A security-first jury will rank the build by its worst finding, not by its average.

---

## 2. Top 10 ways we lose (likelihood × damage)

| # | Way we lose | L | D | Evidence |
|---|---|---|---|---|
| 1 | A judge opens DevTools, edits the order body, and gets a **signed ₹1 order**. "The AI can't change the price" is true, but the *browser* can. | M | **Critical** | `src/app/api/order/route.ts` uses `bundle.monthlyTotalInr` from the body; `OrderRequestSchema.bundle` accepts any numbers. Repro in §4 R-1. |
| 2 | A judge taps an add-on and the product and price on the receipt don't match the card. | **H** | H | `Step3Quote.tsx:110-135` hard-codes P08/P19/P17 with invented prices. |
| 3 | The Hindi demo shows English labels on every step, which undercuts "Hindi-first". | **H** | M | Screens `hi-03`, `hi-04`, `hi-06`. |
| 4 | A judge reads `docs/SECURITY.md` or the README and finds false or stale claims ("PASSED · Zero High/Critical", "Playwright 40/40", "100% WCAG AA", "Gemini 2.0 Flash", "zero voice data", "142-test suite"). Credibility is lost on everything else. | M | H | `docs/SECURITY.md` header and Item 2; `README.md` badges and lines 10, 36, 51. The code uses `gemini-3.8-flash` (`src/server/ai.ts:24`). |
| 5 | "Is your registry lookup timing-safe?" A judge measures it: hits ~6 ms, misses ~62 ms. **The padding is applied only to misses**, the opposite of uniform. JUDGE_QA Q13 claims "padded to a similar time". | M | H | `src/app/api/lookup/gstin/route.ts:52`; §4 R-3. |
| 6 | The live AI explanation promises something the rules didn't compute ("free, immediate installation"), or says "I chose this plan" while we claim the AI never decides. | M | M | Local inject runs 1–2 (Hindi). The `explainRecommendation` output is not checked against the computed numbers. |
| 7 | "Who reviews the Human-review case?" There is no reviewer flow. The "2-hour" SLA is invented copy. | **H** | M | K07 screen `en-05`. `/api/handoff` returns `slaMinutes: 120` and stores nothing. |
| 8 | "Can I order without KYC?" Yes: `/api/order` needs only a consent token, which is reusable for 2 h and unlimited orders. | M | M | §4 R-1 (`consentReuse: 200,200,200`). |
| 9 | Live Gemini is slow (8 s timeout hit on the first call), so the AI moment shows "Template" or a spinner during the slot. | M | M | Local baseline call `TIMEOUT`; `plan/2` §1 records 1.3–11.5 s. |
| 10 | "Where is the dynamicity?" Beyond popularity and add-ons, nothing visibly reacts to inputs on the quote screen. | M | M | No what-if control; the S2 answers are pre-selected defaults. |

## 3. Top 5 questions we currently answer weakly

1. **"Show me that the client can't change the price at checkout."** Today we can't: the order route signs the client's bundle. (R1 fixes it.)
2. **"Your lookup says it's timing-uniform. Prove it."** It isn't, and there is no test. (R3.)
3. **"What happens to a Human-review case, and who sees it?"** Nothing happens; there is no queue. The honest answer is "out of scope, simulated", and the screen says "a person will check within 2 hours".
4. **"How do your 436/473/580 targets follow from these features?"** They are assumed stage rates in `aggregates.json scenarioTable`, not a per-feature model. Say exactly that.
5. **"What does 'offline-tolerant' mean here?"** Nothing is built. Drop the claim (`plan/1` §8 USP 5) or build H4 (not recommended in the time left).

---

## 4. Red-team findings (localhost only)

| ID | Severity | Finding | Reproduction | Fix idea |
|---|---|---|---|---|
| R-1 | **Critical** | **Order price and product tampering.** `/api/order` signs client-supplied `bundle.items`, `monthlyTotalInr`, `oneTimeSetupInr` and `maxContractMonths`. Nothing is recomputed from the catalogue. | `POST /api/consent` (3 boxes) → `POST /api/order` with `items:[{productId:"P05",unitPriceInr:1,...}], monthlyTotalInr:1` → 200. The order token payload shows `monthlyTotalInr:1`, and `/api/tracker` echoes ₹1. | Issue a signed **quote token** from `/api/quote` and `/api/advisor` (product IDs, quantities, totals, rule codes, profile hash). `/api/order` accepts only `quoteToken + consentToken`, re-verifies, and **recomputes** with `buildBundle`. It ignores every client price. |
| R-2 | **High** | **Free text in signed tokens / PII echo.** `maskedGstin` and `maskedUdyam` are free strings. "Ramesh Kumar 9876543210" was signed into the order token and echoed by `/api/tracker`. | Same request as R-1 with `maskedGstin:"Ramesh Kumar 9876543210"`. | Validate with `^\d{2}•{9}[0-9A-Z]{4}$`, or better, derive the mask server-side from the quote token. |
| R-3 | **High** | **Lookup timing oracle + inverted padding.** Median over 8 calls: valid 6 ms, DID_YOU_MEAN 5 ms, garbage/unknown 62 ms. Breaks the AGENTS.md "identical timing class" rule and JUDGE_QA Q13. | 8× `POST /api/lookup/gstin` per case (§0 script). | Pad *every* branch to a fixed floor (for example 120 ms ± jitter) measured from request start. Add a test asserting the medians differ by < 20 ms. |
| R-4 | **Medium** | **Near-match amplifies enumeration.** One request checks every 1-edit neighbour that passes the checksum (~14 registry probes) and returns the neighbour's trade name and city. A bad-checksum input also returns DID_YOU_MEAN. | `32TTNXB7384T1Z0` → `DID_YOU_MEAN Balaji Dental Care LLP, Kochi`. | Offer a near-match only when the checksum fails, return the masked GSTIN plus a 1-letter trade-name hint, and count each lookup as 2 against the limit. |
| R-5 | **Medium** | **Client controls the discount and eligibility inputs on `/api/quote`.** `yearlyDiscountPercent` accepts 0–50, and `hasGstin:true, gstinStatus:"Active"` is trusted without a verified lookup. | `options.yearlyDiscountPercent:50` → `yearlyPlan.discountPercent:50, monthlyEquivalentInr:3595`. | Fix the discount server-side at the catalogue value (10). Carry the GSTIN status inside a signed lookup token, not as a client boolean. |
| R-6 | **Medium** | **Consent token replay / order without KYC.** One consent token placed 3+ orders. No KYC outcome is needed to order. | `consentReuse: [200,200,200]`. | Bind the order to a signed KYC result token (status ≠ Failed) and a one-time `jti` stored in the idempotency store. Leave Human review allowed but flagged. |
| R-7 | **Medium** | **Idempotency key not bound to body; replay skips consent.** Same key + different body returns the first order. A replay with `consentToken:"garbage"` still returns 200 and the stored order token. | `idemDifferentBody` and `idemReplayWithoutConsent` in the script. | Store `sha256(canonical body)` with the key → **409** on mismatch (H10). Check consent before the replay lookup. |
| R-8 | **Low on Vercel / Medium elsewhere** | `getClientIp` trusts the first `x-forwarded-for` entry. Locally, rotating XFF gave 14×200, prepending gave 14×200, and the same XFF gave 429 after 10. Vercel's request-headers page says it **overwrites** XFF and does not forward external IPs, to prevent spoofing. | `sameXff` / `rotatingXff` / `prependXff`. | On Vercel read `x-vercel-forwarded-for` (or keep XFF, documenting the trust assumption). Elsewhere, take the right-most untrusted hop. **Consequence:** the E2E suite's random-XFF trick has no effect on production, which explains known issue §6-1. |
| R-9 | **Medium** | **AI explanation is unchecked free text.** It can state facts the rules didn't compute ("free, immediate installation"). The AI daily cap is per serverless instance. | Local inject runs. | Post-check: every ₹ figure and day count in the text must come from the summary, and a banned-claims list (free/मुफ्त/तुरंत/guarantee/"I chose") falls back to the template. Move the cap counter to Upstash `INCR` with an expiry. |
| R-10 | **Low** | Invented copy: "care@accelbusiness.in" withdrawal contact (`src/i18n/*.json:98`), "within 2 hours" SLA (`/api/handoff`, K07), and template "5 to 8 business days" (`ai.ts getTemplateExplanation`) are not computed. The Hindi retention note states 30-day deletion as fact. | Screens `hi-06`, `en-05`. | Replace with computed values or mark them "Simulated / example". Remove the email. |
| R-11 | **Low** | Order token lives 72 h. Docs say orders expire in 2 h (JUDGE_QA Q11). The idempotency TTL comment says "same life as an order token" (2 h ≠ 72 h). | `src/server/tokens.ts:116`. | Fix the docs, or set the order token to 2 h plus a refresh. |
| R-12 | **Low** | `/api/health` discloses the model name. The rate-limit salt falls back to a hard-coded string. Without an Origin header, CORS is a no-op (acceptable: no cookies). `style-src 'unsafe-inline'`. | `GET /api/health`. | Drop `aiModel`; fail closed on a missing secret (already the case for tokens). |
| — | Pass | Token signature tamper → 401; `alg:none` → 401; consent token used as order token → 401; traversal → 404; cross-origin → 403; bad JSON → uniform 400, no stack. Prompt injection did not move price, product or profile. | — | Keep these as regression tests. |

---

## 5. Known issues (`plan/2` §6): still true?

| # | Issue | Still true? |
|---|---|---|
| 1 | Production E2E not reliably green (429s) | **True, and the cause is now explained:** Vercel overwrites the client `x-forwarded-for`, so the suite's random-IP header is ignored in production and every test shares one bucket (R-8). |
| 2 | Voice unsupported in Firefox | True (not re-tested). |
| 3 | Gemini latency falls back to template | **True:** the first local Hindi call hit the 8 s timeout. |
| 4 | Aggregates can't be regenerated without the CSV | True. |
| 5 | Deck prices must match the site | DEMO_SCRIPT now matches (₹1,697; ₹4,642 + ₹1,500 verified today). **New:** the add-on card prices (₹300/₹200/₹450/₹299) are invented and don't match the catalogue. |
| 6 | Hindi/Punjabi need native review | True, and **worse than listed:** many S2–S4 strings are not translated at all. |
| 7 | Voice/AI unverified on a real phone | True. |
| 8 | Clinic double broadband | True and correct per R_DEP (P09 failover `requires_one_of` a fibre base). The receipt already says "Auto-added (R_DEP)". See H9 in `IDEAS.md`. |
| 9 | Test orders in the production feed | Not checked (production was not touched). |

## 6. Overstated claims (DEMO_SCRIPT / JUDGE_QA / README / SECURITY)

| Claim | Where | Reality |
|---|---|---|
| "the order total is computed in `src/domain/bundle.ts` ... ignores any price in the text" | JUDGE_QA Q7 | True for the quote; **false for the order** (R-1). |
| "orders and consent are signed tokens that expire in two hours" | JUDGE_QA Q11 | Order token is 72 h. |
| "unmatched cases padded to a similar time" | JUDGE_QA Q13 | Padding makes misses ~10× slower (R-3). |
| "Audit Status: PASSED (Zero High/Critical...)", "Verification Date: 15 July 2026" | SECURITY.md header | One critical and two high findings above. The date is the demo "today", not an audit date. |
| "zero voice data ... processed locally by the client device" | SECURITY.md Item 2 | Breaks wording rule §9. Say "processed by the browser's speech service; we never receive or store it." |
| "142-test Vitest suite" | SECURITY.md Item 11 | 294 tests. |
| Playwright "40/40 Passed" badge, "100% WCAG AA compliant", "100% deterministic", "Zod 100% of inputs and outputs" | README | E2E is 36/36 locally. Axe runs on some pages only. AI explanation output is not Zod-validated. Avoid "100%" (§9). |
| "Gemini 2.0 Flash" | README §2 | Code default is `gemini-3.8-flash`. |
| "over 80% of Indian micro-enterprises operate without a formal GSTIN", "63 million" | README §1 | Unsourced; not in `aggregates.json`. |
| "Smart KYC ... in under 10 minutes" | README §1, step labels "~10 min" | Not measured. |
| "offline-tolerant", "resumable across a dropped connection" | `plan/1` §8 USP 4–5 | No service worker. State survives a reload in the same tab (sessionStorage), nothing more. |
| "A person will check this within 2 hours" | K07 screen | No reviewer flow exists; this should be tagged Simulated. |
| DEMO_SCRIPT prices and flows | DEMO_SCRIPT | **Verified correct** today (₹1,697, ₹1,527 yearly, ₹4,642 + ₹1,500, 15/25). |
