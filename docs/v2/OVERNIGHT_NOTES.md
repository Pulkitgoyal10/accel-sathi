# Overnight run notes (started 2026-11-27)

The owner asked for V4 to VFINAL to run unattended, one session per phase, approvals delegated,
and anything that truly needs them (logins, accounts, going live) skipped and written down here.
Every session appends to this file. Newest phase section goes at the bottom.

## Standing rules for this run
- "PLAN FIRST" tasks: the session writes its short plan in its reply and proceeds (approval delegated).
- NEVER push to `main`, deploy production, force-push or rewrite history. VFINAL stops before the merge.
- No account creation, no sign-ins to external dashboards, no downloads of installers.
- Secrets that this project generates itself (for example VAPID keys) may be generated and appended to
  `.env.local` without printing them. Never print or commit any secret value.
- A task is ticked only when its checks pass. Anything red is committed as WIP on its task branch.

## For you in the morning (to do)
- [ ] Vercel (Preview + Production): confirm `PAYMENT_PROVIDER=mock` and `MOCK_WEBHOOK_SECRET` are set.
- [ ] Production database: migrations `0005` and `0006` must be applied before v2 goes live
      (they only add columns). They are applied to the dev Neon database. Reseed there too if you
      want Secure Wi-Fi's waived setup fee reflected in demo orders.
- [ ] `.env.local` has no `UPSTASH_REDIS_REST_URL` / `_TOKEN`: locally, carts and limits use in-memory
      fallbacks, so real Upstash behaviour is not verified.
- [ ] V0a is still unticked in `plan/v2/PROGRESS.md` (merge to main + tag). It needs your "go".
- [ ] Hindi and Punjabi strings added tonight are listed in `docs/I18N_REVIEW.md` for human review.

## V4 (done 2026-11-27: V4a, V4b, V4c, V4d, all pushed to `v2`)
Checks at the end of V4: unit/integration tests, typecheck, lint, build and check:secrets pass;
Playwright Mobile-390x844 77/77.

Decisions made on your behalf:
- Guest cart in Redis is product IDs only, 7 days, without a consent-ledger row (the task asks for it).
  AGENTS.md says unconsented data stays in the tab: please confirm you accept this exception.
- New consent-ledger purpose `order_processing`, recorded when an order is placed (no switch).
- The mock bank calls the real webhook handler in process (signature and de-duplication run as for an
  outside call; there is no network hop).
- The test UPI QR deliberately is not a `upi://` link, so a real payment app cannot act on it.
  The "test card" method was removed from checkout.
- The demo offer `R_OFFER_WIFI` waives only Secure Wi-Fi's own setup fee. It applies wherever the
  rules price a bundle, so older signed quotes containing it show "prices changed".
- `/cart` Checkout now opens `/checkout` (sign-in needed). Guests can still order in the journey.
- Changed test expectations: Cart tab opens `/cart` (was a sheet); `/account` orders shows a link
  (was "will appear here"); two E2E tests now wait for the page to settle before measuring or focusing.

Known gaps: the keyboard/tab-bar E2E test failed twice before the wait was added; trust page has older
"zero database" wording in two other places (lines about FORGET) that predates v2.

## V5 (done 2026-11-27: V5a, V5b, pushed to `v2`)
Checks at the end of V5: unit/integration tests, typecheck, lint, build and check:secrets pass;
Playwright Mobile-390x844 81/81 on the final build.

Built:
- V5a: `/api/jobs/[job]` (QStash signature only), outbox relay (SKIP LOCKED claim + 2-minute lease),
  simulated order progression, retention, `scripts/qstash-schedules.ts`, status updates on `/order/[id]`.
  Also removed a duplicated "Run jobs now" button in the demo drawer.
- V5b: bell, `/account/notifications`, consent-gated `notify()`, web push (`public/sw.js`), optional Resend
  email, a `reminders` job (quote expiring, monthly yearly-billing offer).
- Migration `0007` (adds `outbox.claimed_at`, `outbox.attempts`, `notifications.vars`) applied to the dev DB.
  New packages: `@upstash/qstash`, `web-push`.
- VAPID keys generated and appended to `.env.local`; `VAPID_SUBJECT` is the public site URL.
- Dev database: `demo:reset` run (plain `db:seed` keeps old seed rows, so old notification links stayed).

Decisions made on your behalf (please confirm):
- One simulated installation day is 60 s (`SIM_DAY_SECONDS`). "Run jobs now" also moves the signed-in
  visitor's OWN paid orders one step per press.
- The relay does not touch the demand signal: it is already counted once at order creation.
- In-app notices about your own order or saved quote need no extra switch. KYC notices need the
  notifications consent; offers need marketing consent. Push and email always need notifications consent.
- Saved-quote notices are written directly (no outbox row), so deleting an account leaves no quote ID behind.
- The push pre-prompt is a card on the order page (and after saving a quote) that opens the explaining
  sheet. It does not pop up over the page by itself. "Not now" is remembered on that device.
- KYC "Human review" sends the human-check message; every other non-verified result sends the fix-it one.
- CSP gained `worker-src 'self'` for the service worker.

Changed test expectations (old -> new, reason):
- `payments.test.ts` "Run jobs now" answer: exactly `{ok, expired}` -> contains `{ok, expired, moved: 0}`
  (the answer now also reports moved orders and relayed events).
- `checkout.spec.ts`: sign-in and checkout helpers moved unchanged to `e2e/helpers/shop.ts` for reuse.
- New `e2e/push-worker.spec.ts` uses the full `chromium` channel (the headless shell refuses notifications).
- Note: `account.spec.ts` deletes Dr. Kavya (existing behaviour), so `notifications.spec.ts` uses Ramesh
  unless `E2E_PERSONA=kavya`.

Unverified:
- A real QStash delivery and real schedules (no public URL locally; no schedules were created).
- A real push through Google/Apple/Mozilla to a phone (web-push is mocked in tests; the service worker
  was tested with an injected push). Resend email (no `RESEND_API_KEY`).
- Mongo templates are read with the built-in copy as fallback; tests use the fallback.

For you in the morning (V5):
- [ ] Vercel (Preview + Production): add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (copy from
      `.env.local`), confirm the three `QSTASH_*` keys, and set `JOBS_BASE_URL` to the deployment URL.
- [ ] After deploying: `npx.cmd tsx scripts/qstash-schedules.ts --url=https://<deployment> --create`.
      Three jobs run often; the two every-minute ones are about 2,900 messages a day, so check your QStash
      plan limit (add `--relay-every=5` if needed). Preview deployment protection would block QStash.
- [ ] Production database: apply migration `0007` too, and run `demo:reset` there for the new notification rows.
- [ ] On a real phone (deployed site): place an order, tap Allow, press "Run jobs now" and check the push.
- [ ] Optional: `RESEND_API_KEY` for email. Review the new Hindi and Punjabi strings in `docs/I18N_REVIEW.md`.

## V6 (done 2026-11-27: V6a, V6b, V6c, V6d, pushed to `v2`)
Checks at the end of V6: 1219 unit/integration tests, `npm.cmd run eval` 63/63 (mocked), typecheck, lint,
build and check:secrets pass; Playwright Mobile-390x844 85/85 (full run), then @smoke 21/21 on the final build
(the last changes after the full run: one tool description, a keyword map and /trust card text).

Built:
- V6a: root causes in `docs/ai/DIAGNOSIS.md`. The primary model `gemini-3.7-flash` was over its free **daily**
  quota (429), which the app misreported as "model not found". Fixed error mapping, fallback model list, one
  retry on a lighter model, Redis daily cap + 10 model calls/min per caller, 24 h explanation cache, and AI
  explanations for button-only journeys (they always showed "Template" before).
- V6b: `POST /api/agent` (`src/server/agent/`), 9 read-only tools (one write: a handoff reason code), 5 layers.
- V6c: Ask Sathi bottom sheet on every page, voice, evidence chips, product cards, entry points, tab session only.
- V6d: 60 eval cases, `npm.cmd run eval` / `eval:live`, `docs/ai/EVAL_REPORT.md`, a card on /trust.
  Live run (once): 60/60, 0 rupee amounts not from a tool. 31 showed the model's own reply, 21 were decided by
  rules, 6 were replaced by a guard, 1 timed out, 1 only used the model classifier. All model calls were served
  by `gemini-3.5-flash-lite` (primary over quota). Same author wrote cases and guards: not an independent test;
  passing replies were not read one by one.
- No schema change, no new package. New optional env: `AGENT_MOCK=1` (scripted model, set only by Playwright;
  never set it in Vercel). New script entries `eval`, `eval:live`.

Decisions made on your behalf (please confirm):
- Evidence chips, product cards, buttons and suggestion chips are built by the server from tool calls; the model
  writes only the reply text, so it cannot make up a citation.
- A reply with no tool call is allowed only if it ends by asking a question.
- Extra output guards beyond the task: "install today", "your installation is complete" without a found order,
  prompt leak. A leftover label ("Preferences:") the live model once produced is stripped.
- The floating button is desktop/tablet only; phones use the tab-bar item (a second button would cover the
  sticky bottom buttons).
- S2: Ask Sathi is the main free-text entry; the old one-box advisor is kept under a closed "basic advisor" row.
- "2 failed turns" is counted by the browser (the server stores no chat); a refusal counts as a failed turn.
- The explanation cache key also includes staff, sites and segment, because the text mentions them.
- The daily cap counts logical calls for the advisor and each model step for the agent. A 429 retry is not
  counted separately.
- A handoff row stores the signed-in user ID (or nothing for a guest), a reason code and a fixed sentence.

Changed test expectations (old -> new, reason):
- `ProductDetail.test`: Ask Sathi button disabled "coming soon" -> enabled, opens the chat with the product.
- `layout.test`: tab opens a "coming soon" dialog -> tab asks the chat sheet to open.
- `e2e/voice.spec.ts` (3 tests): first opens the "basic advisor" row, then uses the same mic.
- `playwright.config.ts`: the E2E server now also sets `AGENT_MOCK=1`.

Unverified / known gaps:
- Real Upstash cap, cache and rate limits (no local keys). Real microphone and speech output on a phone.
- Hindi/Punjabi strings (`docs/I18N_REVIEW.md`); some rule titles and reasons inside answers stay English.
- The injection and topic filters are patterns: a rephrased attack can pass them and then relies on the tool and
  output layers (V12 should red-team this). The live model's Hindi wording was spot-checked on one question.
- The live eval ran before the last wording fix of one tool description; it was not repeated.
- While running V6a's Playwright checks I had left the real server on port 3000, which Playwright reused, so
  that run made some extra live Gemini calls. Later E2E runs used Playwright's own server with the key blank.
- **Found, not fixed (outside V6):** the older `/api/advisor` maps needs to category names the catalogue does
  not have ("Mobile", "Security & CCTV", "Cloud & SaaS", "IoT"), and `buildBundle` matches exactly. Verified:
  connectivity, connectivity+cctv and connectivity+mobile+cloud all return the same two products. Fix
  `normalizeCategoryNames` in `src/app/api/advisor/route.ts` (CCTV is in "IoT & Physical", SIMs in
  "Connectivity") and review the changed quotes. Ask Sathi uses the correct names.
- Older, still open: S3 stepper labels are English in Hindi; /trust still says "Zero Database at Rest".
- A leftover WIP branch `origin/task/V6c-ask-sathi-ui` (made while waiting for the usage reset) is fully merged
  into `v2` and can be deleted.

For you in the morning (V6):
- [ ] Set `GEMINI_MODEL=gemini-3.5-flash-lite` (locally and in Vercel) or enable billing for the current model.
      Today every request first gets a 429 from it. Check the free daily limit before a jury demo.
- [ ] Vercel: `AI_DAILY_CAP` set; `AGENT_MOCK` must NOT be set.
- [ ] On a phone: open Ask Sathi, try the mic and the speaker button in Hindi.
- [ ] Decide when to fix the advisor category bug above.

## V7 and V8 (done 2026-11-27: V7a, V7b, V8a, V8b, pushed to `v2`)
Checks: 1246 unit/integration tests, typecheck, lint, build, check:secrets and mocked eval 63/63 pass;
Playwright Mobile-390x844 89/89.

Found and fixed:
- Ask Sathi showed a two-letter live reply ("Db") and, later, a junk "nsatyi:" opening. Both are guarded now.
- V8a had been ticked by mistake in the V5a commit and did not exist. It is built now.
- /impact claimed things aggregates.json does not support (micro payback 20 months, data says 8; digital
  channels converting 3x; CAC under 6,000 after Sathi). Removed or replaced with the data.

Still to do:
- Fixed afterwards: the /console lead-ranking tab now takes every segment, channel and rate from
  aggregates.json (src/domain/leadScore.ts); city is no longer scored.
- Vercel: set GEMINI_VISION_MODEL. With OTP_MODE=demo anyone can sign in as the reviewer.
- A real phone: camera upload, and a live PDF upload.
- The vision model was over-confident on the blurry K04 sample and misread one character.

## V9 (built 2026-11-27, fast-track session)
- 3D size 141.6 KB gzipped (limit 150). React Three Fiber and drei were not used: they load all of three.js.
- OPEN (V9a stays unticked): Lighthouse mobile performance on the final local build is / 75, /products/P04 76, /journey 70
  (budget 85). Accessibility is 100 on all three. /journey loads no 3D code. No pre-V9 baseline was measured.
  /journey also shows layout shift 0.146. Reports: docs/v2/lighthouse/.
- In Lighthouse's headless browser the home page may keep the poster (software 3D now counts as no 3D).
- Not built: shared card-to-detail transition; 3D version of the order route; AI-written milestone text.
- Changed test expectation: ProductDetail "3D placeholder is disabled" -> "View in 3D opens the viewer".
- Hindi and Punjabi strings: docs/I18N_REVIEW.md, sections V9a and V9c/V9d.

## V10 (built 2026-11-27, fast-track session)
- New routes: /api/console/ops (reviewer only), /api/break-it/replay-webhook (no input; each run adds one webhook_events
  row; picks a seeded LIVE order's captured payment). V12 should red-team both.
- No schema change. Hand-off statuses are OPEN -> CLAIMED -> CLOSED. "handoff_closed" is now a live notification kind.
- Changed test expectations: Break It "four cards" -> "six cards". Intro and Trust link text "four" -> "six".
- /trust: removed the pre-v2 "Zero Database" and "retains zero customer PII" claims.
- Still stale (not changed): the "forget"/"zero personal data" wording in the S4 KYC screen, the demo drawer and the
  social share image; the "DPDP Act 2023 Compliant" pill on /trust is a legal claim for you to confirm or remove.
- In the chat shop, "Place order" uses a fixed demo install place (Main Market, Ludhiana), shown before ordering,
  and orders whatever is in the account cart (a returning user's older cart items are listed and included).
- Not tried with the live Gemini model. Hindi and Punjabi: docs/I18N_REVIEW.md, sections V10a and V10b.

## V9a speed pass (2026-11-27)
Done: Hindi and Punjabi words load only when chosen (first-load JS down about 55 to 60 KB); Indic fonts no longer
download on English pages; the analytics banner is in the server HTML, which removed the /journey layout shift
(0.146 -> 0), with a new cookie "accel_analytics_asked=1" (says only that the question was answered).
Six Lighthouse mobile runs on the final code, local machine (two sets of three):
  /             96 90 96 | 97 96 93   median 96   passes
  /products/P04 69 76 66 | 68 66 63   median 67   below 85, no measurable gain
  /journey      83 81 86 | 76 72 76   median 78.5 below 85
Identical code moved about 10 points between sets, so single runs (including the earlier 75/76/70) are weak evidence.
The saved report in docs/v2/lighthouse/ is the last single run.
Tried and reverted: extra React Suspense boundaries (no measurable gain).
Next ideas, not tried: render the journey's first step on the server (its largest text waits for the browser; needs
care for visitors resuming a later step); take zod out of the code every page loads; split the product page so the
lower sections are server components; measure on the deployed site.
