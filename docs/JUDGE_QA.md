# Accel Sathi — Judge Q&A: Hard Questions, Honest Answers

**Airtel SYNC | Track A "Project Udyam Digital" Hackathon 2026**
**Rewritten 2026-11-24 (task T11); updated 2026-11-25 (task R-final) for the Round 2 fixes, which are verified on a local build and not yet on production.** Three sentences per answer. Wording follows `plan/1_PROBLEM_AND_SOLUTION.md` §9: say "unit tested", never a coverage percentage; prices are only what the site computes on screen; the 12 is the number of KYC specimens, not businesses; voice goes to the browser's own speech service. Numbers come from `src/data/aggregates.json` or the running code. Status of record: `plan/2_SOLUTION_BUILT_AND_VALIDATED.md`.

---

## Part A — The decision layer

### Q1: Is the AI deciding prices or eligibility?
No. The language model only turns the owner's words into a schema-checked profile and explains a result that has already been computed, and it has no tools. Price, eligibility and KYC outcomes come from pure TypeScript in `src/domain/`, which gives the same output for the same input and attaches rule IDs and reasons to every decision.

### Q2: How does TOPSIS pick one product, and what are the weights?
For each catalogue slot (for example broadband) we compare the eligible products on four criteria and rank them by closeness to the best-on-every-criterion point: price 35%, segment fit 30%, install speed 20%, popularity 15%. Price and install days count as costs (lower is better), segment fit and popularity as benefits, and ties break by product ID so the result is repeatable. The receipt's "Why this one?" shows each option's price, install days and fit, read from the same ranking object that made the choice.

### Q3: Why those four criteria, and who chose the weights?
They are the four things a small-business buyer can see and check on the receipt: what it costs, whether it is meant for their kind of business, how fast it is live, and what similar businesses chose. The weights are our judgement for a hackathon prototype; they are not fitted to data and we do not claim they are optimal. They sit in one constant (`TOPSIS_WEIGHTS`), they are unit tested, and changing them is a reviewed change to the decision layer.

### Q4: Does popularity let the crowd override eligibility?
No. Eligibility rules run first and remove products the business cannot have; popularity only helps choose among products that already passed. It carries the lowest weight, and on a fresh start it is zero for every product, in which case the other three criteria decide alone.

### Q5: What is the rule registry, and what does the lint boundary add?
`src/domain/rules.ts` holds the rules as data: six eligibility rules (tier, employees, sites, GSTIN, dependency, contract term) and seven KYC rules, each with an ID, a version and a title, and the eligibility engine runs from that list. `/trust` renders its table from the same registry, so the page cannot drift from the code. ESLint forbids the domain folder from importing AI, network, framework, server or Node modules, and a test proves the rule fires, so AI code has no import path into the rules.

### Q6: Can someone just disable the lint rule?
A pull request could, which is why `.github/CODEOWNERS` lists `src/domain/` for the code owner. GitHub only enforces that if branch protection requires code-owner review, and we have not verified that setting on the repository, so treat it as a control we designed rather than one we have proven. The boundary test fails if the lint rule is removed or stops matching.

### Q7: If the AI cannot touch prices, can a prompt injection still change one?
No. The AI receives user text as data, after a scrubber removes phone numbers, emails, PAN, GSTIN, Udyam, Aadhaar-like numbers and any run of nine or more digits, and its output must pass a Zod schema. The price is computed in `src/domain/bundle.ts` and `quote.ts` from the catalogue, never from the text; the quote is signed, and `/api/order` accepts only that signed quote token and recomputes the items and total on the server (a ₹1 body or an edited token is refused: `tests/security/orderIntegrity.test.ts`). If the model's explanation names a rupee amount the rules did not compute, or promises something "free", "instant" or "guaranteed", the guard in `src/server/explanationGuard.ts` replaces it with the template, and `/break-it` attack A3 lets a judge try an injection live.

### Q8: What happens when Gemini is slow, down or over quota?
The server retries once on a lighter model for quota or model errors, then falls back to deterministic templates in English, Hindi and Punjabi, and the screen's tag changes from AI to "Template". The automated tests run in template mode on purpose, so they do not depend on Gemini. We have seen live Gemini answer the advisor in about 2 to 5.5 seconds, which is slow enough that our production E2E waits sometimes time out.

---

## Part B — Data, the live feed, and why no database

### Q9: What does the live feed on `/console` store?
One event per successful order with exactly three fields: segment (one of four values), the product IDs (matching `P` plus two digits) and a timestamp; the schema rejects anything else. With Upstash it keeps the latest 50 events in a list, a per-segment count of product orders, and a 7-day expiry on both. The panel says "Live", reports whether the store is Redis or in-memory, and shows nothing about who ordered.

### Q10: Could the feed identify a customer?
Not from what it holds: there is no name, GSTIN, phone, location or order ID in an event. A segment plus product list from a very small sample could still hint at one business in a quiet hour, which is why this is a demo with synthetic data. The `/trust` page states what the feed contains.

### Q11: Why no database?
Because a database of small-business identities and KYC documents is exactly the breach target we would then have to defend, and the demo does not need one. State lives in the browser tab (`sessionStorage`); consent and quote tokens are signed and expire in two hours, and the order token (which the tracker reads) expires in 72 hours. The only server-side writes are the anonymous demand event and a short-lived idempotency record for retried orders, both with expiry.

### Q12: What is stored for the idempotency key?
Under a SHA-256 hash of the key (the raw key is never stored), for two hours: the order response (order ID, signed order token, tracker and the server-recomputed totals; no GSTIN or Udyam, masked or not) and a SHA-256 hash of the validated request body. A repeat with the same key and the same body returns the stored order with `Idempotent-Replay: true`, and creates no second order and no second feed event. The same key with a different body (another quote, or a changed billing choice) gets 409 `IDEMPOTENCY_KEY_REUSED`. The consent and quote tokens are verified before the stored order is looked up, so a replay with an invalid consent token gets 401, never the stored order. Tests: `tests/server/orderIdempotency.test.ts`.

### Q13: Can someone scrape the registries?
There is no list, search or export endpoint; each lookup takes one exact ID and is limited to 10 requests a minute per client. Valid, invalid, unknown and blocked IDs return the same response shape, and every response except a 429 is held to 150 ms plus 0–20 ms random jitter, measured from the start of the request (input validation included). In the timing test (15 calls per class, local route handler) the GSTIN medians were 170.9–171.5 ms for a hit, a typo, an unknown ID, garbage and an empty body, and 170.9–172.1 ms for Udyam (over three more runs, every median stayed within 157.1–172.2 ms and no two classes were more than 15.1 ms apart); before the fix they were 0.4 ms for a hit and 59.9 ms for an unknown ID. A near-match ("did you mean") is only computed when the input fails the format or the GSTIN checksum, so a checksum-valid unknown GSTIN costs one registry lookup and reveals nothing about its neighbours. Near-match screens show the masked identifier, trade name and city only: GSTIN as first two, nine bullets, last four. Tests: `tests/security/lookupTiming.test.ts`, `tests/security/nearMatchGate.test.ts`.

### Q14: What are the registries, and how many are there?
They are synthetic: thousands of fictional GST and Udyam records, plus 12 KYC specimens that we use to demonstrate outcomes such as a cancelled GSTIN or a name mismatch. They are tagged "Simulated" on screen, and no real GSTN, Udyam, DigiLocker or e-sign service is called.

---

## Part C — Product and claims

### Q15: What is real and what is simulated?
Real code with unit tests: the rules and registry, GSTIN format and checksum, eligibility, bundle pricing, TOPSIS ranking, KYC rules, token signing, the AI scrubber and the live feed (414 unit tests in 43 files passed on 2026-11-25). Simulated and tagged on screen: registries, OCR, DigiLocker, e-sign, OTP, WhatsApp delivery, UPI autopay and the tracker clock. The WhatsApp channel runs the same quote routes as the web journey, and an E2E test checks the two show the same price.

### Q16: What if there is no GSTIN?
The owner continues. The rule `R_GSTIN` excludes only the products that require a GSTIN, and 15 of the 25 catalogue products do not, so the owner sees those, and `/browse` lists them with the reason for each of the other 10. In our synthetic lead sample (`aggregates.json`), 9.6% of leads with a GSTIN activated against 2.0% without, which is the gap this removes as a first-step barrier.

### Q17: What do the impact numbers mean?
Today's figures are computed offline from the 5,000 synthetic leads: 368 activated, 7.4%, with 1,485 avoidable drops (827 visits, 385 quotes, 273 KYC paperwork). The conservative, base and stretch scenarios of 436, 473 and 580 customers on the same budget are targets labelled as such, not measurements. We do not state a payback period or a percentage uplift as a result.

### Q18: Is voice typing private?
Speech is processed by the browser's own speech service; we never receive or store the audio. The resulting text goes through the same PII scrubber before any AI call. Voice depends on browser support (not in Firefox) and has not been verified on a real phone.

### Q19: How is the DPDP Act handled?
We ask for itemised, purpose-specific consent before any document step, and sign the consent as a token that expires in two hours. The server keeps no personal records, so there is nothing to retain or delete afterwards. This is an illustration of the general approach, not a legal opinion or a compliance certification.

### Q20: Why not build on an open-source ERP or billing framework?
Those systems keep persistent customer records, which is the opposite of our design, and the GPL-licensed ones could not be copied into this code. We took ideas only and wrote the rules from scratch in plain TypeScript. That is also what lets the decision layer stay small enough to review.

### Q21: Does it work on a phone?
The layout is designed from 360 px up with no horizontal scroll, and the E2E suite passes at 390×844, 360×800 and 1280×800 on a local build (63 of 63 on 2026-11-25). It has not been tested on a real Android phone. On production, a full suite from one address trips the per-client rate limit (HTTP 429), because Vercel overwrites the test's `x-forwarded-for`; so production is checked with a five-test `@prod` smoke that places no orders, which for the Round 2 code is pending the merge and deploy.

### Q22: Why does the clinic bundle have two broadband lines?
The failover product requires a fibre base, so the catalogue's dependency rule adds Biz Fibre 100 beside the AirFiber that won the ranking. The receipt says so on that line. If a customer already has a fibre line, the next step is to let them tell the advisor so; that is not built.

---

## Part D — Round 2 additions

### Q23: How can I check a price myself?
Every quote is signed. "Verify this price" on the receipt (or its QR) opens `/verify`, where the server checks the signature and expiry and re-runs the same rules from today's catalogue that `/api/order` uses, then shows three answers: genuine signature, recomputed by rules, matches. A token edited in the browser, for example to ₹1, comes back "not genuine" with no items or price shown. Tests: `tests/server/verify.test.ts`, `e2e/verify.spec.ts`.

### Q24: What is `/break-it`, and is it a real attack?
Four fixed attacks a judge can run against this same server: forge a price, send your own price, talk the AI into it, scrape the registry. Each card shows the live HTTP status, the rule or finding it defends and the test that proves it, and turns red ("Unexpected") if a defence fails, which a component test checks. The payloads are constants with no free-text input, no attack places an order, and nothing is stored.

### Q25: Can one consent be reused, or an order be placed without KYC?
Yes, today: a consent token is valid for two hours and can authorise more than one order, and `/api/order` does not require a KYC result (finding R-6 in our own audit). Orders are synthetic and nothing personal is stored, so we state it as a limitation rather than hide it. The fix is to bind each order to a signed KYC result and a one-time consent ID in the shared store; that needs new server state, so it was left out of this round.

## Part E — v2 security and scale (2026-11-27)

> Parts A to D were written before v2. Answers there that say "no database" or "nothing personal is stored" describe
> the Round 2 build; v2 stores consented data (see Q26).

### Q26: What do you store now, and how is it protected?
Only what a consent covers: email or phone encrypted (with a separate lookup hash), GSTIN masked, orders, and
extracted document fields (masked, expiring). Never document images. Export and delete are in the product.

### Q27: Did you security-test v2?
Yes, ourselves, on a local build (`docs/audit/V2_SECURITY_AUDIT.md`): sign-in, record access, CSRF, price tampering,
payment-message forgery and replay, uploads, the agent, logs, headers and dependencies. We found and fixed two medium
issues. It is not an independent audit.

### Q28: What is the biggest security hole today?
Demo sign-in. No SMS or email provider is connected, so the code is shown on screen and anyone who knows an address
can open that demo account, including the reviewer's. That is acceptable only with made-up data. With
`OTP_MODE=live` no codes are issued until a provider is added.

### Q29: Does it scale to 1 lakh users a month?
We have evidence, not proof. A local load test reached 100 virtual users, 16,708 requests and no errors; pages p95
113 ms. Checkout p95 was 1.37 s, over our 1.2 s limit, because of round trips from our laptop to the database in
Singapore. The Vercel preview was not load tested. Free tiers would not carry 1 lakh users: our estimate is
₹4,500 – ₹27,000 a month (`docs/scale/CAPACITY.md`).
