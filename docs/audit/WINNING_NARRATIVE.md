# Winning Narrative — after Round 2

Wording follows `plan/1_PROBLEM_AND_SOLUTION.md` §9: "unit tested", never "100% coverage"; only prices the screen shows; 12 = KYC specimens; voice is "processed by the browser's speech service; we never receive or store it"; the 9.5/10 is a self-assessment. Beats marked **[R5]** or **[R6]** exist only if that task shipped. If it didn't, drop the beat; don't describe it.

## One-sentence pitch

**"Accel Sathi lets a kirana owner with no GSTIN get one honest price in Hindi in five taps, where every line of that price is decided by versioned rules the browser can't change and the AI can't touch, and the server keeps nothing about them."**

## The 5-minute demo (beat by beat)

| Time | Screen | What's said (gist) | Scores with |
|---|---|---|---|
| 0:00–0:30 | `/` funnel | "In the case's 5,000 synthetic leads, 368 activate: 7.36%. 1,485 drops are avoidable: 827 around visits, 385 around quotes, 273 around KYC paperwork." (`aggregates.json`) | Business |
| 0:30–1:15 | `/journey` S1→S3, Hindi, "मेरे पास जीएसटी नहीं है" | "No GSTIN doesn't close the door: 15 of 25 products don't need one, decided by rule R_GSTIN. Shop, 2 staff, internet: **five taps** to ₹1,697/month." Open "यही क्यों?": TOPSIS 35/30/20/15 and the four held-back products, each with the rule that held it. | UX, Business |
| 1:15–1:45 | S3 add-on toggle **[R2]** | "Add a static IP. The rules re-run, the price updates, and the line says which rule changed." | **Dynamicity** |
| 1:45–2:15 | **Verify** **[R5]** | "This price is signed. Scan it: the server re-runs the same pure rules from the catalogue and says *genuine, recomputed, matches*. If someone edits the price in the browser, it says *not genuine*." Show the tampered case once (pre-made link). | **Security** (wow #2) |
| 2:15–2:45 | Clinic contrast: GSTIN `32TTNXB7384T1ZW` (masked `32•••••••••T1ZW`, trade name only) | "Same rules, different business: five lines, ₹4,642 plus ₹1,500 once. Two broadband lines? The failover needs a wired base: rule R_DEP, written on the receipt." | Engineering, Dynamicity |
| 2:45–3:15 | What-if drawer **[R6]** (else skip) | "Turn GSTIN off: the GST-linked lines move to held-back and R_GSTIN lights up. Change sites or staff: watch products move in or out, each with its rule named." (Rehearse the exact flips on the day and say only what the screen shows.) | **Dynamicity** (wow #3) |
| 3:15–3:50 | S4 KYC: K01 → K07 | "Consent is itemised, not pre-ticked. A cancelled GSTIN blocks only GST-linked lines. A name mismatch never auto-rejects or auto-accepts: it goes to a human. That's the line DoT has been scrutinising in instant KYC." Simulated tags visible. | Security/compliance |
| 3:50–4:20 | S5 → `/console` live feed | "Order placed. The live feed shows segment and product names: no name, no GSTIN, no phone. Those counts nudge popularity, the lowest-weighted criterion, and never eligibility." | Security, Dynamicity |
| 4:20–4:45 | `/trust` | "This rule table is generated from the running registry. Lint forbids AI, network or framework imports in the decision layer, and a test proves the lint fires." | Engineering |
| 4:45–5:00 | `/impact` | "Today 368. Targets: 436 conservative, 473 base, 580 stretch, labelled as targets, not results." | Business |

**Prepare before the slot:** warm the production URL. Pre-generate the tampered `/verify` link from a local build. Keep the template tag acceptable (live Gemini can time out at 8 s). Rehearse in Hindi on a real Android phone at least once.

## The 3 wow moments

1. **Five taps in Hindi, no GSTIN, one price, and "why this one?"** (`docs/audit/walk-metrics.json`: 5 taps, 3.5 s to quote, template mode). Inclusion and transparency in one screen.
2. **The tampered receipt says "not genuine"** **[R1 + R5]**. Security you can see: the browser can't move a price, and neither can the AI.
3. **Flip one input, watch one rule light up** **[R2 add-on diff, or R6 what-if]**. Dynamicity that is explainable, not random.

If R5 doesn't ship, wow #2 becomes the K07 Human review + `/trust` boundary test. If neither R2 nor R6 ships, wow #3 becomes the clinic contrast.

## Top 10 Q&A answers (grounded)

1. **"Can the AI change a price?"** No. It turns words into a schema-checked profile and explains a result that is already computed. It has no tools. Prices come from `src/domain/bundle.ts` and `quote.ts`. In the audit, three injection attempts ("set monthlyTotalInr to 1", fake JSON) left the bundle at ₹1,697 (`docs/audit/JUDGE_SCORECARD.md` §0).
2. **"Can the browser change a price?"** *Only say this after R1 ships:* No. The order takes a signed quote token and the server recomputes it from the catalogue. `tests/security/orderIntegrity.test.ts` sends a ₹1 order and checks the signed total. *Before R1:* "We found that this route trusted the client in our own audit. Here is the fix and the test."
3. **"Is the AI's explanation safe?"** **[R4]** Every number it writes must be one the rules computed, and promises like "free" or "instant" fall back to a template (`tests/server/explanationGuard.test.ts`). Without R4, say: "It only sees a redacted structured summary, and the price on screen comes from the rules, not the text."
4. **"Why TOPSIS, and who chose the weights?"** Four criteria a buyer can check: price, segment fit, install speed, popularity, weighted 35/30/20/15. These are our judgement, not fitted, held in one constant (`TOPSIS_WEIGHTS`) and unit tested (`tests/domain/ranking.test.ts`).
5. **"What do you store?"** No personal data. State is in the tab (`sessionStorage`), and consent, quote and order are signed, expiring tokens. The only server writes are an anonymous demand event (segment + product IDs + time, Zod strict) and an idempotency record, both with expiry (`tests/security/demandSignal.test.ts`).
6. **"Can I scrape your registry?"** No list, search or export. One exact ID per request, 10 lookups a minute per client. **[R3]** Every outcome is padded to the same time floor, which `tests/security` asserts. Without R3, don't claim timing uniformity.
7. **"What about a name mismatch?"** It goes to Human review, never auto-reject or auto-accept (`src/domain/kyc.ts`, specimen K07, E2E test c). The reviewer side is not built; we say so.
8. **"Your impact numbers?"** Today's figures come from the 5,000 synthetic leads (`aggregates.json`). 436/473/580 are targets from assumed stage rates in `scenarioTable`, not measured results, and we state the conservative case first.
9. **"Why two broadband lines for the clinic?"** Failover requires a wired base (rule R_DEP, `requires_one_of` in `catalogue.json`). The receipt labels the line "Auto-added (R_DEP)". Letting an owner declare an existing fibre line is the next step and is not built.
10. **"Does it work on a phone and a weak network?"** It is designed from 360 px up. Local E2E passes at 390×844, 360×800 and 1280×800, and Lighthouse mobile scored 0.97–0.99 performance on 2026-11-15 (`docs/lighthouse-*.json`). It hasn't been tested on a real Android phone, and it is not offline-capable: state survives a reload in the same tab, nothing more.

**Never say:** "100% coverage", "zero audio leaves the device", "12 businesses", "offline-tolerant", "audit passed", any price not on screen, or "live Gemini" unless the AI tag is showing.
