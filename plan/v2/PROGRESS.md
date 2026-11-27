# v2 Progress Tracker

Claude Code ticks a box only after the task's Definition of Done passed, the site ran, and the commit was pushed to `v2`. Estimates are guesses. Cut lines: see `README.md`.

| ID | Task | Phase file | Depends on | Mode | Cut | Est. h | Needs (env / human) | Status |
|---|---|---|---|---|---|---|---|---|
| V0a | Merge Round 2 → main, deploy, tag v1-demo-stable, create `v2` | V0_freeze | — | normal | A | 0.5 | You: say "go"; check Vercel | [ ] |
| V0b | AGENTS v2 principle, CLAUDE.md, Back-button fix (BUILD_PLAN_3 E1) | V0_freeze | V0a | PLAN FIRST | A | 1 | You: approve the AGENTS.md text | [x] |
| V1a | Postgres: Neon + Drizzle schema + migrations + PGlite tests | V1_data_platform | V0b | PLAN FIRST | A | 2 | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | [x] 2026-11-26 |
| V1b | MongoDB: client + collections + Zod + TTL indexes + memory-server tests | V1_data_platform | V0b | normal | A | 1.5 | `MONGODB_URI`, `MONGODB_DB` | [x] 2026-11-26 |
| V1c | Cache layer: `cached()` + tags + stampede lock + deep health + lint boundary | V1_data_platform | V1a, V1b | normal | A | 1 | — | [x] 2026-11-26 |
| V1d | Big mock data: seed + reset scripts (MOCK_DATA_SPEC) | V1_data_platform | V1c | PLAN FIRST | A | 2.5 | — | [x] 2026-11-26 |
| V2a | Product content en/hi/pa in Mongo + image pipeline + credits | V2_products | V1d | normal | A | 2 | image source (optional): `PIXABAY_API_KEY` / `IMAGE_SOURCE` | [x] 2026-11-26 |
| V2b | `/products` listing: categories, filters, sort (TOPSIS fit), Fuse search | V2_products | V2a | normal | A | 1.5 | — | [x] 2026-11-26 |
| V2c | `/products/[id]` detail: gallery, specs, FAQ, eligibility badge, bought-together, sample reviews | V2_products | V2b | normal | A | 2 | — | [x] 2026-11-26 |
| V2d | Header + nav redesign, mobile tab bar, compare tray, cmdk search | V2_products | V2c | normal | A | 1.5 | — | [x] 2026-11-26 |
| V3a | Better Auth: anonymous session, email OTP + demo code, linking | V3_accounts | V1a | PLAN FIRST | A | 2 | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `OTP_MODE`, `RESEND_API_KEY` (optional), `PII_ENC_KEY` | [x] 2026-11-26 |
| V3b | Save nudges at the 5 moments + saved quotes + journey resume | V3_accounts | V3a | normal | A | 2 | — | [x] 2026-11-27 |
| V3c | `/account` + Privacy Center (consents, export, delete) + IDOR/OTP/CSRF/PII tests | V3_accounts | V3b | PLAN FIRST | A | 2 | — | [x] 2026-11-27 |
| V4a | Guest cart (Redis) → merge on sign-in; `/cart` bundle page | V4_commerce | V2c, V3a | normal | A | 1.5 | — | [x] 2026-11-27 |
| V4b | Checkout + `createOrder` transaction (recompute, idempotency UNIQUE, outbox) | V4_commerce | V4a | PLAN FIRST | A | 1.5 | — | [x] 2026-11-27 |
| V4c | Mock payments: adapter, `/pay/mock`, signed webhook, expiry, receipt | V4_commerce | V4b | PLAN FIRST | A | 2 | `PAYMENT_PROVIDER`, `MOCK_WEBHOOK_SECRET` | [x] 2026-11-27 |
| V4d | Offers engine (pure) + Demo offer badges + urgency nudges | V4_commerce | V4c | normal | A | 1 | — | [x] 2026-11-27 |
| V5a | Outbox relay + QStash jobs + order-status progression | V5_notifications | V4c | PLAN FIRST | B | 2 | `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | [x] 2026-11-27 |
| V5b | Notifications: bell centre, Web Push (consent), email | V5_notifications | V5a | normal | B | 2 | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | [x] 2026-11-27 |
| V6a | AI diagnosis + Gemini key + Redis daily cap + explanation cache | V6_ai_agent | V1c | normal | A | 1 | **`GEMINI_API_KEY`, `GEMINI_MODEL`** (you give these here) | [x] 2026-11-27 |
| V6b | Agent backend: read-only tools + 5 guardrail layers | V6_ai_agent | V6a, V2c | PLAN FIRST | A | 2.5 | — | [x] 2026-11-27 |
| V6c | Ask Sathi UI: bottom sheet, voice, evidence chips, on every page | V6_ai_agent | V6b | normal | A | 1.5 | — | [x] 2026-11-27 |
| V6d | AI evals: 60+ cases, CI (mocked) + live runner + report | V6_ai_agent | V6c | normal | A | 1 | — | [x] 2026-11-27 |
| V7a | KYC document extraction (Gemini vision) → Mongo TTL → rules → `kyc_cases` | V7_kyc_documents | V3c, V6a | PLAN FIRST | B | 2.5 | `GEMINI_VISION_MODEL` | [x] 2026-11-27 |
| V7b | Console review queue + reviewer sign-in + hash-chained audit log | V7_kyc_documents | V7a | normal | B | 2.5 | — | [x] 2026-11-27 |
| V8a | First-party events (consent-gated) + rollups | V8_impact | V5a | normal | B | 1.5 | — | [x] 2026-11-27 |
| V8b | Dynamic `/impact`: simulated live stream, real panel, scenario lab, charts | V8_impact | V8a | normal | B | 2.5 | — | [x] 2026-11-27 |
| V9a | Motion system + landing redesign | V9_3d_motion | V2d | normal | A | 2 | — | [ ] built 2026-11-27; open: Lighthouse performance below 85 on /products/P04 and /journey |
| V9b | 3D hero (R3F) with fallbacks + budget | V9_3d_motion | V9a | normal | A | 2 | — | [x] 2026-11-27 |
| V9c | 3D product viewer (procedural models) + studio renders | V9_3d_motion | V9b, V2c | normal | A | 2 | — | [x] 2026-11-27 |
| V9d | 3D / animated order tracker | V9_3d_motion | V9c, V5a | normal | C | 1.5 | — | [x] 2026-11-27 |
| V10a | Console on real data (orders, payments, handoffs, demand) | V10_console_whatsapp_trust | V7b | normal | C | 1.5 | — | [x] 2026-11-27 |
| V10b | WhatsApp parity (agent + checkout) + Trust upgrades + 2 new break-it attacks | V10_console_whatsapp_trust | V10a, V6c | normal | C | 2.5 | — | [x] 2026-11-27 |
| V11 | Scale proof: k6 load test + cache metrics + capacity sheet | V11_scale | V4c, V6c | normal | A | 3 | You: install k6 | [x] 2026-11-27 (local only; checkout p95 1.37 s misses 1.2 s; preview not tested) |
| V12 | Security pass v2: red-team new surfaces, fix, docs | V12_security | V3c, V4c, V6d | PLAN FIRST | A | 3 | — | [x] 2026-11-27 (local only; demo sign-in High stays open by design; Sentry skipped) |
| VFINAL | Gate, phone run, docs, merge v2 → main, deploy, tag v2-demo | VFINAL_release | all in your cut line | PLAN FIRST | A | 3 | You: phone test + "go" | [ ] |
