# Big Mock Data Spec (used from V1d on)

**Purpose:** every screen should look alive and believable in a demo — busy console queues, real-looking order histories, moving charts — while staying **100% synthetic, deterministic and labelled.**

## Rules (non-negotiable)

1. **Synthetic only.** No real people, phone numbers or emails.
   - Emails use the reserved `.test` domain (`ramesh.k@demo.test`).
   - Phones are never stored raw: only the hash plus the masked form `+91 •••••• 4821`.
   - GSTINs and Udyam numbers come only from the existing synthetic registries in `src/server/data/`.
2. **Deterministic.** One seed (`SEED=20261125`). Running `db:seed` twice gives identical data. Uses `@faker-js/faker` with the `en_IN` locale and `faker.seed(SEED)`, plus our own word lists for trade names.
3. **Grounded in `src/data/aggregates.json`.** Segment mix, language mix, drop reasons, install-day bands and funnel rates come from that file, never invented.
4. **Labelled.** Every seeded row and document carries `source: 'seed'` (a column or field). The UI shows a **"Demo data"** pill wherever seeded data is displayed. Simulated time-based behaviour shows **"Simulated"**.
5. **Resettable.** `npm.cmd run demo:reset` restores the exact seeded state, in under 60 s on the free tiers (run it before every rehearsal and the live demo).
6. **Prices are never seeded.** Every seeded order's items and totals are computed by calling `buildBundle` + `quote()` for a seeded profile, so seeded orders always pass `/verify`.

## Scripts (built in V1d)

| Command | What it does |
|---|---|
| `npm.cmd run db:migrate` | Apply Drizzle migrations to the target DB |
| `npm.cmd run db:seed` | Seed Postgres + Mongo (dev by default; `-- --target=prod` only in VFINAL after "go") |
| `npm.cmd run demo:reset` | Truncate seeded and demo-session data, re-seed, clear the related Redis cache keys |
| `npm.cmd run seed:report` | Print counts per table and collection + distribution checks (used in tests) |

Seeding is idempotent, uses batched inserts (500 rows per batch), and stays well within the free tiers (Postgres under ~60 MB, Mongo under ~25 MB).

## Volumes and distributions

### Businesses and people (Postgres)
| Entity | Count | Distribution / source |
|---|---|---|
| `business_profiles` | **2,000** | Segment shares from `aggregates.segmentTable` lead shares (micro ≈ 54%, prof ≈ 25%, multi and mfg the rest). Cities from the GSTIN registry's state codes, with tier 1/2 by city. Employees and sites per segment from the recipe profiles ±noise. GSTIN present/absent following `aggregates.gstinEffect` (withGstin 3,534 of 5,000 ≈ 71%). Masked GSTIN + hash only |
| `users` | **600** registered + 1,400 anonymous-only profiles | Language preference from `aggregates.languageMix` (Hindi ≈ 43%, English ≈ 23%, …; non-supported languages map to en with a note) |
| **Demo personas** (fixed, documented in `docs/v2/DEMO_PERSONAS.md`) | 5 | (1) **Ramesh — kirana, Ludhiana, Hindi, no GSTIN**, 1 saved quote, 0 orders. (2) **Dr. Kavya — clinic, Bengaluru, English, GSTIN active**, 1 live order + 2 notifications. (3) **Gurpreet — factory, Punjab, Punjabi**, KYC NEEDS_REVIEW. (4) **Anita — multi-site retail, Pune**, payment failed → retry offer. (5) **Reviewer Arjun — console reviewer role**. Each signs in with email `<name>@demo.test` and the **demo code `246810`**, only when `OTP_MODE=demo` |
| `consents` | ≈ 1,500 rows | Registered users: save_progress 100%, notifications ~60%, analytics ~70%, marketing ~25% |

### Commerce (Postgres)
| Entity | Count | Distribution |
|---|---|---|
| `saved_quotes` | **1,800** | 1–3 per registered user; ~30% expired; bundles from `buildBundle` |
| `orders` | **3,000 over the last 90 days** | Weekday pattern (Mon–Sat high, Sun low); a **festive spike** (+35%) in one 7-day window; segment-weighted; statuses: LIVE 55%, INSTALLING 12%, CONFIRMED 8%, PAID 5%, PENDING 3%, CANCELLED 17% (cancellation reasons from `aggregates.dropReasonsByStage`) |
| `order_items` | ≈ 9,000 | From recompute only |
| `order_events` | ≈ 14,000 | Timelines from `computeTrackerTimeline`; install days follow `aggregates.npsByInstallDays` bands |
| `payments` | ≈ 3,400 | Success 85%, failed 10% (half retried successfully), pending 5%; methods: UPI QR 45%, UPI ID 25%, Autopay 20%, test card 10% |
| `notifications` | ≈ 8,000 | Per order and quote events; ~40% unread for active users |
| `kyc_cases` | **400** | PASSED 70%, NEEDS_REVIEW 18% (name mismatch, address older than 90 days, blurred doc), FAILED 12%; rule codes from `kyc.ts` |
| `handoffs` | **150** | Reasons: complex multi-site, KYC mismatch, voice help, pricing question; AI-style briefs written from templates (no PII) |
| `events` (first-party analytics) | **≈ 60,000 over 90 days** | Funnel stages landing → advisor → quote → kyc → order → live. **Days 90–46 ("before Sathi")** use the baseline step rates from `aggregates.funnel.stepRates`. **Days 45–0 ("with Sathi, simulated")** use the **Conservative target** rates from `aggregates.scenarioTable`. Labelled on `/impact` as *"Demo data simulated with the Conservative target rates — not measured results."* |
| `daily_funnel_stats` | 90 days × stages × segments | Computed from `events` by the real rollup job (never seeded directly) |
| `audit_log` | ≈ 500 | Reviewer actions on seeded KYC cases, chain valid |

### Documents and content (MongoDB)
| Collection | Count | Content |
|---|---|---|
| `product_content` | **25** | Per product, in en/hi/pa: headline, 4–6 highlights, a 120–180-word description, a specs table (category-specific: speed, data, SLA, ports, storage, resolution, …), 5 FAQs, 3–4 images (`/products/<id>/1.webp…`), `model3d.kind` (router, ont, sim, cctv, sensor, phone, ap, cloud, shield, van), badges ("No GSTIN needed" from R_GSTIN, never hand-typed) |
| `product_content.reviews` | **6 per product = 150** | Rating 3–5 (mean ~4.2), short text in the 3 languages, persona-style names ("Owner, bakery, Indore"); the UI label **"Sample reviews (demo)"** is always visible |
| `doc_extractions` | **400** (one per KYC case) | Masked fields + confidence scores; `createdAt` spread over 25 days (so the 30-day TTL visibly removes old ones over time) |
| `offers` | **8** | Pay yearly −10% (real rule); install-slot urgency; setup fee waived with Secure Wi-Fi (demo); multi-site bundle; first-month data booster (demo); festive banner (demo); referral (demo); "complete KYC today" nudge. All `demo: true` except the yearly rule |
| `nudge_rules` | **10** | The 5 account-save moments + quote expiring + payment failed retry + KYC fix reminder + install-slot + abandoned cart (consented only) |
| `notification_templates` | **20 × 3 languages** | For every notification kind |
| `sim_runs` | 1 seed config | For the `/impact` "Simulated live" stream (seeded generator, 2 s ticks) |

### Redis (warm-up after seed)
- `sathi:pop:<segment>` sorted sets filled from the last 7 days of seeded orders (so TOPSIS popularity and "picked today" nudges have real counts).
- `sathi:feed` with the latest 50 seeded order events (`/console` live panel never looks empty).
- Cache keys are cleared, not pre-filled.

## Tests that guard the data (`tests/seed/*.test.ts`, written in V1d)
- Counts are within ±2% of the spec; segment and language shares within ±3 points of `aggregates.json`.
- Every seeded order recomputes to its stored total (`recomputeFromQuoteToken` / `quote()`).
- No raw phone, email (other than `@demo.test`) or full GSTIN anywhere in Postgres or Mongo (regex scan).
- Determinism: two seeds into PGlite produce identical hashes of the data.
- Every seeded row has `source = 'seed'`.

## What this makes visible in the demo
- `/products`: every product with photos, specs, reviews, live "picked today" counts.
- `/account` as Dr. Kavya: an order history, a live order tracker, unread notifications.
- `/console`: 70+ KYC cases to review, 150 handoffs, a moving live feed, payment failures to act on.
- `/impact`: 90 days of charts with a visible "before vs with Sathi (simulated)" shift, plus the live ticking stream.
- Agent: questions like "mere jaisi dukaan ke liye kaunsa plan?" answered with real catalogue + popularity data.
