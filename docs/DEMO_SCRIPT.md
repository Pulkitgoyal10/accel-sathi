# Accel Sathi — 3-Minute Live Pitch & Demo Script
**Airtel SYNC | YTL Hackathon 2026 · Track A "Project Udyam Digital"**
**Speakers:** Speaker 1 (problem and business value) · Speaker 2 (live product)
**Rewritten 2026-11-24 (task T11).** Every price below was produced by running the site's own code (`POST /api/advisor` on a local build, template mode) on that date. Say only what the screen shows; if the screen differs from this page, the screen wins. Prices are **per month, excluding GST**, as the quote screen labels them.

---

## Timing map

| Time | Beat | Route |
| :--- | :--- | :--- |
| 0:00 – 0:20 | 1. The leaky funnel | `/` |
| 0:20 – 0:55 | 2. Micro business: Hindi, no GSTIN, one price, "Why this one?" | `/journey` S1–S3 |
| 0:55 – 1:25 | 3. Clinic contrast: same rules, different fit | `/journey` S1–S3 |
| 1:25 – 1:45 | 4. GST-free quick browse | `/browse` |
| 1:45 – 2:10 | 5. Smart KYC specimens | `/journey` S4 |
| 2:10 – 2:30 | 6. Order, then the live feed | `/journey` S5 → `/console` |
| 2:30 – 2:50 | 7. Trust: rule registry and boundary | `/trust` |
| 2:50 – 3:00 | 8. Impact, labelled as targets | `/impact` |

Warm up the production URL five minutes before the slot. Run mostly in template mode; show the AI tag once on purpose.

---

## Beat 1 · The leaky funnel (0:00 – 0:20) · `/`

**Speaker 1:** "In our synthetic 5,000-lead sample, 368 become paying customers: 7.4%. Of the 4,632 who drop, 1,485 are avoidable: 827 around field visits, 385 around confusing quotes, 273 around KYC paperwork."
(Source: `aggregates.json`, built offline from the synthetic leads file. The data is fictional.)

**Speaker 2:** "Accel Sathi is a mobile-first, Hindi-first journey from lead to order in one sitting."

## Beat 2 · Micro business (0:20 – 0:55) · `/journey`

**Screen:** S1 → tap "I don't have a GSTIN" (the screen says "15 of 25 products require no GSTIN"). S2: Hindi, micro business (a shop), 2 staff, 1 site, connectivity.

**Speaker 2:** "No GSTIN does not close the door. The AI only turns what the owner says into a structured profile and explains the result; the price and eligibility come from rules."

**S3 receipt, computed:**

| Line | Qty | Unit | Monthly | Install |
|---|---|---|---|---|
| Biz 5G AirFiber 100 (P04) | 1 | ₹999 | ₹999 | 2 days |
| Business Postpaid 299 (P07) | 2 | ₹349 | ₹698 | 1 day |
| **Total** | | | **₹1,697/month**, no setup fee | |

With the yearly toggle on, the screen shows ₹1,527/month (the UI takes 10% off and rounds).

**Speaker 1:** "Tap 'Why this one?'. For broadband there were three options; AirFiber 100 won on price and install speed. Four products were held back, and each says which rule held it: Biz Fibre 1G fails R_TIER, R_EMP and R_GSTIN; the leased lines fail R_EMP and R_GSTIN; SD-WAN fails R_EMP, R_SITES and R_GSTIN. The scores come from TOPSIS with fixed weights: price 35%, segment fit 30%, install speed 20%, popularity 15%."

## Beat 3 · Clinic contrast (0:55 – 1:25) · `/journey`

**Screen:** restart. S1: enter the demo GSTIN `32TTNXB7384T1ZW` → "Balaji Dental Care LLP, Kochi" (shown masked as `32•••••••••T1ZW`; trade name only). S2: professional office, 5 staff, 1 site, connectivity.

**S3 receipt, computed:**

| Line | Qty | Unit | Monthly | Setup |
|---|---|---|---|---|
| Biz 5G AirFiber 100 (P04) | 1 | ₹999 | ₹999 | — |
| Business Postpaid 299 (P07) | 5 | ₹349 | ₹1,745 | — |
| Backup 4G/5G Failover (P09) | 1 | ₹549 | ₹549 | ₹1,500 one-time |
| Static IP (P11) | 1 | ₹250 | ₹250 | — |
| Biz Fibre 100 (P01) | 1 | ₹1,099 | ₹1,099 | — |
| **Total** | | | **₹4,642/month + ₹1,500 one-time** | |

**Speaker 2:** "Same rules, different business: five lines instead of two, plus failover and a static IP. The rules did not change; the fit did."

**If asked why two broadband lines:** the receipt says Fibre 100 was "added automatically as prerequisite connectivity base for Backup 4G/5G Failover". That is the catalogue's dependency rule (R_DEP), not a recommendation by the AI.

**Check on the day:** the S2 choices that produce exactly this bundle are "connectivity" as the need. Run it once before presenting and use the figures the screen shows.

## Beat 4 · GST-free quick browse (1:25 – 1:45) · `/browse`

**Speaker 2:** "Some owners want to see products before answering questions. `/browse` shows the 15 products that need no GSTIN, worked out by the same R_GSTIN rule, not a hard-coded list. 'Show all 25 · 10 need a GSTIN' reveals the rest, each with its reason." Pick one product; point out that it appears in S2 ("You picked …") and S3.

## Beat 5 · Smart KYC (1:45 – 2:10) · `/journey` S4

**Speaker 1:** "Consent is itemised before any document is processed. Registries, OCR, DigiLocker, e-sign and OTP are simulated and tagged 'Simulated' on screen."
**Speaker 2:** Run specimen K01 (cancelled GSTIN): the GST-linked products are blocked and the owner can continue on the GST-free lines. Run K03 (clean): KYC completes. K07 (name mismatch) goes to Human review. (All three are covered by the E2E suite.)

## Beat 6 · Order and live feed (2:10 – 2:30) · S5 → `/console`

**Speaker 2:** Place the order (S5 tracker; the clock and WhatsApp messages are simulated). Switch to `/console`: the "Live now" panel shows the order as segment and product names only: `micro · Biz 5G AirFiber 100 + Business Postpaid 299`. "No name, no GSTIN, no phone. The same counts nudge the popularity weight in the ranking."

(Production check on 2026-11-24: the feed returned the E2E test orders from Redis. Delete nothing by hand; they age out. If the panel says the feed is in-memory, Upstash is not reachable and the panel will say so.)

## Beat 7 · Trust (2:30 – 2:50) · `/trust`

**Speaker 1:** "This rule table is generated from the running registry: six eligibility rules, seven KYC rules, each with an ID and version. Lint fails if AI, network or framework code is imported into the decision layer, and a test proves it. The server stores no personal data."

## Beat 8 · Impact (2:50 – 3:00) · `/impact`

**Speaker 1:** "Every number here is either computed from the lead sample or labelled 'target'. Today: 368 customers on a ₹55.4 lakh budget. The conservative, base and stretch targets are 436, 473 and 580 customers on the same budget. These are targets, not results."

---

## Official judge verification statement

> "The journey is live. The rules engine, GSTIN checksum, quote and KYC checks are real code with unit tests. Registries, OCR, DigiLocker, e-sign, OTP, WhatsApp and UPI autopay are simulated and tagged on screen. The AI only converts text to structured data and explains; it never decides. The server stores no personal data."

## Cue card

```
0:00 FUNNEL   5,000 -> 368 (7.4%). 1,485 avoidable: 827 visits / 385 quotes / 273 KYC
0:20 MICRO    No GSTIN, Hindi. AirFiber 100 ₹999 + 2 x ₹349 = ₹1,697/mo. Why this one? TOPSIS 35/30/20/15
0:55 CLINIC   GSTIN 32TTNXB7384T1ZW. 5 lines + failover + static IP = ₹4,642/mo + ₹1,500 once
1:25 BROWSE   15 of 25 need no GSTIN (R_GSTIN). Pick -> carries to S3
1:45 KYC      K01 blocked GST lines, K03 clean, K07 human review. Simulated tags
2:10 ORDER    -> /console live feed: segment + products only
2:30 TRUST    Registry-generated rule table. Lint boundary. No database of people
2:50 IMPACT   368 today; targets 436 / 473 / 580. Say "target".
```

## Do not say

- "Zero audio leaves the device" (voice goes to the browser's speech service; we never receive or store it).
- "100% test coverage" (say "unit tested").
- "12 businesses" for the registries (12 is the number of KYC specimens).
- Any price that is not on the screen in front of you. The older ₹6,642 and "+58% / 582 customers / 2.8-month payback" lines are gone: the first is not what the site computes, and the last two are not in `aggregates.json`.
- "Live Gemini" unless the AI tag is showing.
