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
