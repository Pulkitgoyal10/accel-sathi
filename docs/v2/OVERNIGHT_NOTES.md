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
