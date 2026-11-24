# Round 2 Ideas — scored

Scales: **Impact** = judge impact 1–5 · **Vis** = demo visibility 1–5 · **Fit** = security/dynamicity fit 1–5 · **Risk** = risk of breaking the demo 1–5 (high = risky) · **Hrs** = build hours.
Budget: ~6 h of build time (12 h total, 6 h kept for rehearsal). Findings referenced as R-n are in `JUDGE_SCORECARD.md` §4.

**Hard constraints** (breaking any of these makes an idea NO): AGENTS.md (no stored PII, no accounts, no third-party scripts, no `NEXT_PUBLIC_` secrets, mobile-first, Simulated tags, no invented numbers); free tier only; no database of people; demonstrable in under 60 s or answers a likely judge question; must not destabilise the working journey.

## A. Hypotheses H1–H14 (accept or reject, with evidence)

| ID | Idea | Verdict and reasoning |
|---|---|---|
| H1 | Verifiable decision receipt (signed quote, QR, `/verify` recomputes) | **ACCEPT, split in two.** The signed quote token is not a nice-to-have: it is **the fix for the critical R-1** (order must take a server-signed quote, not a client bundle). The `/verify` page + QR is then cheap (jose is already in `src/server/tokens.ts`, `qrcode` is installed) and turns the fix into a visible security moment. The QR must encode only the token, and the token must carry no PII (product IDs, quantities, totals, rule codes, masked GSTIN derived server-side). |
| H2 | What-if panel on S3 | **ACCEPT, below the cut line.** It is the strongest *dynamicity* visual, but it needs a new UI surface on the busiest screen (Risk 3). It only becomes credible after the add-on cards are fixed (R2). A lighter version is to fix the add-ons so they come from the catalogue and highlight the rule that changed (fits in R2). |
| H3 | Journey stopwatch | **LATER.** The measured number would be real (3–4 s to quote in `walk-metrics.json`), but comparing it with the 17.6-day *install* baseline mixes two different things, which a business judge would call out. It is better said verbally: "5 taps to a price." |
| H4 | Offline PWA + POST queue | **NO.** A service worker plus a queued order POST changes caching under a nonce-based CSP and interacts with idempotency, which makes Risk 5 on a working demo. Remove the "offline-tolerant" claim from `plan/1` §8 instead. |
| H5 | Cross-device resume code from a signed token | **LATER.** No PII is needed (a token carrying the step and profile enums), but a judge won't ask for it in 5 minutes. It works as a roadmap line. |
| H6 | More AI touchpoints that never decide | **PARTIAL.** First make the *existing* touchpoint safe: the explanation guard (R-9) is a BUILD. New touchpoints (S4 fix-it sentence, handoff brief) add surface where the AI can say something wrong, so they are LATER. |
| H7 | Marathi (10.1% of leads, `aggregates.json languageMix`) | **NO for now.** Hindi is not fully translated yet (S2–S4 hard-coded English). Adding a fourth language without a native reviewer breaks the AGENTS.md review rule. Finishing Hindi first is BUILD (inside R2). |
| H8 | Tamper-evident decision log | **LATER.** A hash chain needs a shared append-only store (Upstash list) and a viewer. The verifiable receipt (H1) gives the judge the same "can't be faked" proof per decision, at lower cost. Keep it as "Roadmap" on `/trust`. |
| H9 | Clinic double broadband | **Current behaviour is correct.** P09 Backup Failover requires a fibre base (`requires_one_of`, rule R_DEP), and the receipt already labels Fibre 100 "Auto-added (R_DEP)" (screen `en-04`). Don't change the rule. Optionally add one sentence to the receipt line: "Failover needs a wired line to back up; AirFiber is wireless." Fold that into R2 if time allows. |
| H10 | Bind idempotency key to a body hash (409) | **ACCEPT** inside R3 (R-7). About 20 minutes plus a test. |
| H11 | Remove unused deps | **LATER.** Nothing in `src/` imports framer-motion or 7 of the 8 Radix packages (`plan/2` §3), so tree-shaking already keeps them out of the client bundle and Lighthouse would barely move (it is already 0.97–0.99 mobile, `docs/lighthouse-*.json`). It saves `npm ci` time, which no judge sees. Do it only if R-final has slack. |
| H12 | `/console` reviewer view for NEEDS_REVIEW cases | **LATER.** It answers a real weak question (Q3 in the scorecard), but there is nothing to review without storing the case server-side. That means a PII-free case record (ruleId + masked IDs + TTL), which is new surface. In the time left, tag the "2-hour review" as Simulated and say "agent side is roadmap". |
| H13 | Production E2E reliability | **ACCEPT the explanation, not more code.** Vercel overwrites XFF (R-8), so the random-IP header never worked on production. The safe option: run production E2E as a **smoke subset** (`@prod` tag, ≤ 8 lookups) and keep the full suite local. Never weaken the limit or add a bypass header. This fits into R-final. |
| H14 | Connectors: branch protection, Vercel MCP, MCP in Claude Desktop | **PARTIAL.** Branch protection with required code-owner review is a 2-minute **human** task in GitHub settings and turns JUDGE_QA Q6 from "designed" into "proven". Trying the judge MCP in Claude Desktop is a 10-minute human task and gives a strong live moment for Q&A. The Vercel MCP is optional. None of it is code. |

## B. New ideas (four lanes)

### UI/UX
| # | Idea |
|---|---|
| U1 | Translate every hard-coded S2–S4 label (chips, CTA, receipt headings, consent purposes) into hi/pa via `src/i18n/*.json`, and list them in `docs/I18N_REVIEW.md`. |
| U2 | Add-on cards generated from the catalogue (IDs, names, prices from `getProductById` + `priceMode`), with eligibility shown by rule. |
| U3 | Collapse S2 to 3 visible questions (type, staff, need), with "more details" for setup/spend. |
| U4 | Raise the 44 px floor on language chips, "Why this one?" toggles and text links (2–7 per screen under 44 px). |
| U5 | Sticky CTA must not cover receipt lines: add bottom padding equal to the CTA height plus the safe area. |
| U6 | Mark the "2-hour human review" and "callback" copy as Simulated; remove the invented email. |
| U7 | A "Verified ✓" chip on the price that opens the `/verify` view (pairs with H1). |

### Functionality
| # | Idea |
|---|---|
| F1 | Server-signed quote token; `/api/order` recomputes from it (fix for R-1/R-2). |
| F2 | `/verify` page + QR on the receipt (H1 visible half). |
| F3 | Order requires a signed KYC result token (not Failed) plus a one-time consent `jti` (R-6). |
| F4 | Fix the yearly discount server-side (R-5). |
| F5 | AI explanation guard: numbers ⊆ computed, banned-claims list, template fallback (R-9). |
| F6 | What-if drawer on S3 (H2). |
| F7 | "Your bundle changed because rule X" diff when an add-on is toggled (light H2). |

### Tech stack / engineering
| # | Idea |
|---|---|
| T1 | Uniform lookup timing floor on every branch + a statistical test (R-3). |
| T2 | Near-match only on checksum failure, with a reduced reveal (R-4). |
| T3 | `getClientIp`: prefer `x-vercel-forwarded-for`, document the trust model, unit test (R-8). |
| T4 | Idempotency body hash → 409; consent check before replay (R-7, H10). |
| T5 | AI daily cap in Upstash (`INCR` + expiry) instead of per-instance memory. |
| T6 | Property-based test: for random profiles, `/api/order` total == `buildBundle` total. |
| T7 | Remove unused deps (H11). |
| T8 | Docs honesty pass: SECURITY.md, README, JUDGE_QA Q7/Q11/Q13, `plan/1` USP 4–5. |
| T9 | Production E2E `@prod` smoke subset (H13). |

### Connectors / integrations (free tier)
| # | Idea |
|---|---|
| C1 | GitHub branch protection + required code-owner review on `src/domain/` (human, 2 min). |
| C2 | Judge MCP tried live in Claude Desktop, with a screenshot in `plan/MCP_SETUP.md` (human, 10 min). |
| C3 | Add a `verify_receipt` tool to the judge MCP that recomputes a quote token offline. |
| C4 | GitHub Actions: run `check:secrets` and the boundary test on every PR (CI exists; confirm both run). |
| C5 | Vercel MCP or `vercel inspect` to prove which commit production serves (`plan/2` §1 "not checked"). |
| C6 | Upstash: store the AI daily cap (T5) and the consent `jti` (F3) with expiry. Same free DB. |

## C. Scored table (every idea)

| ID | Idea | Impact | Vis | Fit | Risk | Hrs | Verdict |
|---|---|---|---|---|---|---|---|
| F1 | Signed quote token; order recomputes (R-1, R-2) | 5 | 3 | 5 | 3 | 1.5 | **BUILD** |
| U2 | Add-ons from catalogue | 4 | 5 | 4 | 2 | 0.5 | **BUILD** |
| U1 | Translate hard-coded hi/pa strings | 4 | 5 | 2 | 1 | 0.75 | **BUILD** |
| T1 | Uniform lookup timing + test (R-3) | 4 | 2 | 5 | 1 | 0.5 | **BUILD** |
| T4 / H10 | Idempotency body hash 409; consent before replay | 3 | 1 | 5 | 1 | 0.3 | **BUILD** |
| F4 | Server-fixed yearly discount (R-5) | 3 | 1 | 5 | 1 | 0.2 | **BUILD** |
| T3 | `getClientIp` trust model (R-8) | 3 | 1 | 4 | 1 | 0.2 | **BUILD** |
| T2 | Near-match reduced reveal (R-4) | 3 | 1 | 4 | 2 | 0.3 | **BUILD** |
| F5 | AI explanation guard (R-9) | 4 | 2 | 5 | 1 | 0.5 | **BUILD** |
| F2 / H1 | `/verify` + QR on receipt | 5 | 5 | 5 | 2 | 1.0 | **BUILD** |
| T8 | Docs honesty pass | 4 | 1 | 3 | 1 | 0.5 | **BUILD** (in R-final) |
| U6 | Simulated tags on SLA copy; remove email | 3 | 2 | 3 | 1 | 0.2 | **BUILD** (in R2) |
| T9 / H13 | Prod E2E smoke subset | 2 | 1 | 2 | 1 | 0.3 | **BUILD** (in R-final) |
| C1 / H14 | Branch protection (human) | 3 | 1 | 4 | 1 | 0.05 | **BUILD (human)** |
| C2 / H14 | MCP in Claude Desktop (human) | 3 | 4 | 3 | 1 | 0.2 | **BUILD (human)** |
| F6 / H2 | What-if drawer | 4 | 5 | 5 | 3 | 1.5 | **LATER** (first below the cut) |
| F7 | Rule diff on add-on toggle | 3 | 4 | 5 | 2 | 0.75 | LATER |
| F3 | KYC token + consent `jti` (R-6) | 3 | 1 | 5 | 3 | 1.0 | LATER |
| T6 | Property test order == bundle | 3 | 1 | 4 | 1 | 0.3 | **BUILD** (in R1) |
| C3 | MCP `verify_receipt` tool | 3 | 3 | 4 | 1 | 0.5 | LATER |
| T5 / C6 | AI cap in Upstash | 2 | 1 | 3 | 2 | 0.5 | LATER |
| U3 | Shorter S2 | 3 | 3 | 1 | 3 | 1.0 | LATER |
| U4 | 44 px floor everywhere | 2 | 2 | 1 | 2 | 0.5 | LATER |
| U5 | Sticky CTA padding | 2 | 2 | 1 | 1 | 0.2 | **BUILD** (in R2) |
| U7 | "Verified ✓" chip | 3 | 4 | 4 | 1 | 0.2 | **BUILD** (in R5) |
| C4 | Confirm CI runs secrets + boundary | 2 | 1 | 3 | 1 | 0.1 | **BUILD** (in R-final) |
| C5 | Prove prod commit | 2 | 1 | 2 | 1 | 0.2 | **BUILD (human)** |
| H3 | Stopwatch | 2 | 3 | 2 | 2 | 0.75 | LATER |
| H4 | Offline PWA | 3 | 2 | 1 | 5 | 3.0 | **NO** |
| H5 | Resume code | 2 | 2 | 2 | 2 | 1.0 | LATER |
| H6 | New AI touchpoints | 2 | 3 | 2 | 3 | 1.5 | LATER (F5 first) |
| H7 | Marathi | 2 | 2 | 1 | 2 | 2.0 | **NO** (no reviewer; Hindi not finished) |
| H8 | Hash-chain decision log | 3 | 2 | 4 | 3 | 2.0 | LATER |
| H9 | Double broadband | 2 | 2 | 2 | 1 | 0.1 | Keep rule; optional one-line copy in R2 |
| H11 | Remove unused deps | 1 | 1 | 1 | 2 | 0.3 | LATER |
| H12 | Reviewer console | 3 | 4 | 3 | 4 | 2.5 | LATER |
| — | Hosted "Ask the judge MCP" web page | 2 | 3 | 2 | 3 | 2.0 | **NO** (duplicates `/trust`; new surface) |
| — | Real Gemini live in E2E | 1 | 1 | 1 | 4 | 0.5 | **NO** (flaky, burns quota) |

**Selected BUILD set ≈ 6 h** → `plan/BUILD_PLAN_2.md` R1–R5 + R-final.
