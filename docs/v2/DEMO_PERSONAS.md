# Demo personas

Five fixed, synthetic accounts, created by `npm.cmd run db:seed` (and restored by `npm.cmd run demo:reset`).
Everything about them is fictional, labelled `source = 'seed'` in the database and **"Demo data"** on screen.

**Sign-in (from V3a):** email `<name>@demo.test` and the **demo code `246810`**.
The demo code works **only when `OTP_MODE=demo`**. With any other value it is rejected.
Sign in at `/account` (the **Account** tab on phones, the person icon on wider screens), or from the journey: reach your price (step 3) and tap **Save**. The personas are found only if the data was seeded with the same `PII_ENC_KEY` the app uses.
Deleting a persona in the Privacy Center really deletes it; run `npm.cmd run demo:reset` to restore it.

| # | Persona | Email | Business | Language | What they show |
|---|---|---|---|---|---|
| 1 | **Ramesh Kumar** | `ramesh@demo.test` | Kirana store, Ludhiana, no GSTIN | Hindi | The GSTIN-optional story. 1 saved quote, **0 orders**. Best for "I have no GSTIN, can I still get a plan?" |
| 2 | **Dr. Kavya Rao** | `kavya@demo.test` | Clinic, Bengaluru, GSTIN active | English | A finished journey. **1 LIVE order** and **2 unread notifications** (installation booked, line live). Best for the order tracker and the bell centre |
| 3 | **Gurpreet Singh** | `gurpreet@demo.test` | Factory, Ludhiana, Punjab | Punjabi | A KYC case in **NEEDS_REVIEW**. Best for the human-review path and Punjabi copy |
| 4 | **Anita Deshmukh** | `anita@demo.test` | Multi-site retail, Pune (3 sites) | English | A **PENDING order whose payment failed**, with the retry offer. Best for the payment-failure and nudge beats |
| 5 | **Reviewer Arjun** | `arjun@demo.test` | (console reviewer role) | English | Signs in as a **reviewer** (`role = 'reviewer'`). Best for the `/console` review queue |

## Where to click

Routes marked **now** exist today. The others arrive with the task named in brackets.

- **Ramesh** → sign in → `/account` (**now**): saved quote; `/account/privacy` for consents, download and delete. Start a quote from `/journey` (**now**) and compare with his saved quote.
- **Kavya** → `/account` (**now**): saved quote and masked business profile. Her LIVE order is in the data download; the order list arrives with V4. The tracker page is `/journey` step 5 (**now**, simulated clock); the bell (V5) shows the 2 unread notifications.
- **Gurpreet** → `/console` (V10): his case is in the NEEDS_REVIEW queue (about 70 such cases in total). In `/journey` (**now**), KYC specimen K07 shows the same "a person would check this" pattern.
- **Anita** → `/account` (V4): the PENDING order will show a failed payment and a retry button (V4c). Today it is only in the data download.
- **Arjun** → `/console` (**now**, `/console` exists; the reviewer queue is V10): review queue, 150 handoffs, the live feed.

## Numbers behind the demo

Run `npm.cmd run seed:report` for the exact row counts and the check of every distribution against `src/data/aggregates.json`.
Segment, language, GSTIN, status, payment and funnel shares all come from that file (never typed by hand).
Days 90 to 46 of the 90-day event history use the **baseline** funnel rates; days 45 to 0 use the **Conservative target** rates and are labelled
*"Demo data simulated with the Conservative target rates — not measured results."*

## Reset

`npm.cmd run demo:reset` deletes every `source = 'seed'` row and document, clears the demand-signal and `cache:*` Redis keys, and re-seeds.
Run it before every rehearsal and before the live demo. It takes about 20 seconds against the free tiers.
Live (non-seed) rows are never touched.
