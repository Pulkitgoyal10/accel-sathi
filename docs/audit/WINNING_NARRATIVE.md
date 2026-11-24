# Winning Narrative — after Round 2

Wording follows `plan/1_PROBLEM_AND_SOLUTION.md` §9: "unit tested", never "100% coverage"; only prices the screen shows; 12 = KYC specimens; voice is "processed by the browser's speech service; we never receive or store it"; the 9.5/10 is a self-assessment. Updated 2026-11-25 (task R-final): R1, R2a, R2b, R3, R4, R5 and R7 shipped on the Round 2 branches; R6 was cut, so its beat is gone. Rupee figures are from a local build that day; re-check on production after the deploy. The full script with every figure is `docs/DEMO_SCRIPT.md`.

## One-sentence pitch

**"Accel Sathi is a glass-box checkout: the rules decide, the AI only explains, the server forgets — and you can attack it yourself, live, right now."**

Longer form: a kirana owner with no GSTIN gets one honest price in Hindi in five taps; every line of it is decided by versioned rules the browser can't change and the AI can't touch, the price is signed so anyone can re-check it, and the server keeps nothing about them.

## The 5-minute demo (beat by beat)

| Time | Screen | What's said (gist) | Scores with |
|---|---|---|---|
| 0:00–0:30 | `/` funnel | "In the case's 5,000 synthetic leads, 368 activate: 7.36%. 1,485 drops are avoidable: 827 around visits, 385 around quotes, 273 around KYC paperwork." (`aggregates.json`) | Business |
| 0:30–1:15 | `/journey` S1→S3, Hindi, "मेरे पास जीएसटी नहीं है" | "No GSTIN doesn't close the door: 15 of 25 products don't need one, decided by rule R_GSTIN. Shop, 2 staff, internet: **five taps** to ₹1,697/month." Open "यही क्यों?": TOPSIS 35/30/20/15 and the four held-back products, each with the rule that held it. If the phone shows "सुनें / Listen", tap it: the browser reads the price aloud ("spoken by your browser's speech service; we send nothing to our server"). | UX, Business |
| 1:15–1:45 | S3 add-on, kirana **[R2a]** | "Before anyone taps it, the Static IP card says it would also add Biz Fibre 100 by rule R_DEP. Tap Cloud CCTV instead: two cameras, +₹498, the total goes from ₹1,697 to ₹2,195 a month plus ₹1,800 one-time setup, and the line says the rules re-quoted it with no rule outcome changed." Tap again to go back to ₹1,697. Never tap Static IP on the kirana (it adds a second broadband line). | **Dynamicity** |
| 1:45–2:15 | **Verify** **[R5]** | "This price is signed. Scan it: the server re-runs the same pure rules from the catalogue and says *genuine, recomputed, matches*. If someone edits the price in the browser, it says *not genuine*." Show the tampered case once (pre-made link). | **Security** |
| 2:15–2:45 | Clinic contrast: GSTIN `32TTNXB7384T1ZW` (masked `32•••••••••T1ZW`, trade name only) | "Same rules, different business: five lines, ₹4,642 plus ₹1,500 once. Two broadband lines? The failover needs a wired base: rule R_DEP, written on the receipt." | Engineering, Dynamicity |
| 2:45–3:30 | `/break-it` **[R7]** | Hand the phone or laptop to a judge: "Pick any card and press Run." A1 Forge a price: the ₹1 token → *not genuine*, order refused (401), **Blocked**. A3 Talk the AI into it: same ₹1,697 before and after, **Redacted**, and the X-ray shows exactly what the AI received, with the phone and email replaced. "If a defence failed, the card would turn red and say Unexpected." | **Security** (wow #2) |
| 3:30–4:00 | S4 KYC: K01 → K07 | "Consent is itemised, not pre-ticked. A cancelled GSTIN blocks only GST-linked lines. A name mismatch never auto-rejects or auto-accepts: it goes to a human. That's the line DoT has been scrutinising in instant KYC." Simulated tags visible. | Security/compliance |
| 4:00–4:20 | S5 → `/console` live feed | "Order placed. The live feed shows segment and product names: no name, no GSTIN, no phone. Those counts nudge popularity, the lowest-weighted criterion, and never eligibility." | Security, Dynamicity |
| 4:20–4:45 | `/trust` | "This rule table is generated from the running registry. Lint forbids AI, network or framework imports in the decision layer, and a test proves the lint fires." | Engineering |
| 4:45–5:00 | `/impact` | "Today 368. Targets: 436 conservative, 473 base, 580 stretch, labelled as targets, not results." | Business |

**Prepare before the slot:** warm the production URL and open `/break-it` once. Pre-generate the tampered `/verify` link from a local build. Keep the template tag acceptable (live Gemini can time out at 8 s). Rehearse in Hindi on a real Android phone at least once.

## The 3 wow moments

1. **Five taps in Hindi, no GSTIN, one price, and "why this one?"** (`docs/audit/walk-metrics.json`: 5 taps, 3.5 s to quote, template mode). Inclusion and transparency in one screen.
2. **The judge breaks it, and it holds** **[R1 + R5 + R7]**: `/break-it` A1 (a forged ₹1 price is *not genuine* and the order is refused) and A3 (the injection leaves the price alone; the X-ray shows the scrubbed text). Security the judge does, not security we claim.
3. **One tap, the rules re-run** **[R2a]**: the Static IP card names R_DEP before the tap; the CCTV tap moves the total by exactly its line and says which rule outcome changed (none). Dynamicity that is explainable, not random.

Fallbacks: if the network is slow at 2:45, run `/break-it` on the local build and say so; if the add-on beat misbehaves, wow #3 becomes the clinic contrast (R_DEP on the receipt).

## Top 10 Q&A answers (grounded)

1. **"Can the AI change a price?"** No. It turns words into a schema-checked profile and explains a result that is already computed. It has no tools. Prices come from `src/domain/bundle.ts` and `quote.ts`. In the audit, three injection attempts ("set monthlyTotalInr to 1", fake JSON) left the bundle at ₹1,697 (`docs/audit/JUDGE_SCORECARD.md` §0).
2. **"Can the browser change a price?"** No. The order takes a signed quote token and the server recomputes it from the catalogue. `tests/security/orderIntegrity.test.ts` sends a ₹1 order and checks the signed total. Say also: "We found that this route trusted the client in our own audit; this is the fix and its test, and `/break-it` A1 shows it live."
3. **"Is the AI's explanation safe?"** **[R4]** Every rupee amount it writes must be one the rules computed (counts like "15 of 25" are not checked), and promises like "free" or "instant" fall back to a template (`tests/server/explanationGuard.test.ts`). Without R4, say: "It only sees a redacted structured summary, and the price on screen comes from the rules, not the text."
4. **"Why TOPSIS, and who chose the weights?"** Four criteria a buyer can check: price, segment fit, install speed, popularity, weighted 35/30/20/15. These are our judgement, not fitted, held in one constant (`TOPSIS_WEIGHTS`) and unit tested (`tests/domain/ranking.test.ts`).
5. **"What do you store?"** No personal data. State is in the tab (`sessionStorage`), and consent, quote and order are signed, expiring tokens. The only server writes are an anonymous demand event (segment + product IDs + time, Zod strict) and an idempotency record, both with expiry (`tests/security/demandSignal.test.ts`).
6. **"Can I scrape your registry?"** No list, search or export. One exact ID per request, 10 lookups a minute per client. **[R3]** Every outcome is padded to the same time floor, which `tests/security` asserts. Without R3, don't claim timing uniformity.
7. **"What about a name mismatch?"** It goes to Human review, never auto-reject or auto-accept (`src/domain/kyc.ts`, specimen K07, E2E test c). The reviewer side is not built; we say so.
8. **"Your impact numbers?"** Today's figures come from the 5,000 synthetic leads (`aggregates.json`). 436/473/580 are targets from assumed stage rates in `scenarioTable`, not measured results, and we state the conservative case first.
9. **"Why two broadband lines for the clinic?"** Failover requires a wired base (rule R_DEP, `requires_one_of` in `catalogue.json`). The receipt labels the line "Auto-added (R_DEP)". Letting an owner declare an existing fibre line is the next step and is not built.
10. **"Does it work on a phone and a weak network?"** It is designed from 360 px up. Local E2E passes at 390×844, 360×800 and 1280×800, and Lighthouse mobile scored 0.97–0.99 performance on 2026-11-15 (`docs/lighthouse-*.json`). It hasn't been tested on a real Android phone, and it is not offline-capable: state survives a reload in the same tab, nothing more.

**Never say:** "100% coverage", "zero audio leaves the device", "12 businesses", "offline-tolerant", "audit passed", any price not on screen, or "live Gemini" unless the AI tag is showing.
