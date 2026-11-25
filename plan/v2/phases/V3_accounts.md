# Phase V3 — Progressive accounts, saved progress, Privacy Center

**Why:** users shouldn't lose a quote or KYC progress on a flaky network, and Airtel needs returning customers. But nothing is forced: guest by default, account by consent, deletion on request.

---

## V3a — Better Auth: anonymous → email OTP / demo code → linked — PLAN FIRST

**Needs:** `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `OTP_MODE`, `PII_ENC_KEY`; optional `RESEND_API_KEY` → `SETUP_ACCOUNTS.md §4`.

**Task instructions:**
```
Read plan/V2_BLUEPRINT.md §6 and §11. Check the current Better Auth docs (anonymous
plugin, email OTP plugin, Drizzle adapter, Next.js App Router integration) before
coding.
1. Add better-auth (+ resend if the key exists). Generate its Drizzle schema into
   src/server/db/schema.ts, then migrate.
2. Anonymous session on the first journey interaction (not on page load for bots);
   email OTP sign-in; phone sign-in ONLY in demo mode with an on-screen code (labelled
   "Simulated — demo code"); persona emails accept 246810 only when OTP_MODE=demo.
   OTP: hashed, 10-min expiry, 5 tries, per-contact + per-IP limits (reuse
   Upstash).
3. On sign-in, link the anonymous user: move the cart, saved quotes and journey state.
4. Cookies httpOnly, Secure (prod), SameSite=Lax; session rotation; an origin check on
   all mutating routes (middleware). CSP updated if needed (no third-party scripts).
5. Store email/phone as encryptPII + hashLookup (V1a helpers); never in logs.
6. Sign-in UI: a bottom sheet (vaul) with email → code → done, en/hi/pa, loading/error
   states, and "Continue as guest" always visible.
7. Tests: OTP brute force blocked after 5; expired code rejected; demo code rejected
   when OTP_MODE != demo; linking moves the cart and quotes; the session id changes on
   sign-in; raw email never present in the DB (scan).
```
**You should see:** http://localhost:3000/journey → get a quote → tap "Save" → enter `ramesh@demo.test` → code `246810` → you're signed in as Ramesh, and the quote is still on screen.

---

## V3b — Save nudges at the 5 moments + saved quotes + resume

**Task instructions:**
```
1. Nudge sheets per blueprint §6 table (S3 quote shown; 2+ add-on changes or 3 min on
   S3; S4 start; checkout = sign-in required; returning-visit banner only with
   consent). Rules come from Mongo nudge_rules (seeded) and are evaluated by a pure
   function src/domain/nudges.ts (input: state + events + consents → nudge id or
   null), with a Redis cooldown per user and rule.
2. saved_quotes: save stores the quote token hash + items/qty + total from recompute;
   opening a saved quote re-verifies it through the /verify logic (genuine + matches)
   or shows "Prices changed — get a fresh quote".
3. "Continue where you left off" card on / for signed-in users (latest journey step +
   saved quote).
4. Tests: the nudge function per moment (unit); cooldown respected; a saved quote
   reopens with matches:true; a tampered saved quote is refused.
```
**You should see:** as a guest at S3, a friendly "Save this quote" sheet appears once (dismiss it and it doesn't nag again). Signed in as Ramesh, the home page shows "Continue where you left off".

---

## V3c — `/account` + Privacy Center + security tests — PLAN FIRST

**Task instructions:**
```
1. /account (sign-in required): My quotes, My orders (V4 fills it), Notifications
   (V5 fills it), Business profile (masked GSTIN only), Sign out.
2. /account/privacy — Privacy Center: consent toggles (save_progress, notifications,
   analytics, marketing) writing to the append-only consents ledger; "Download my data"
   (JSON of everything about the user, masked where the DB is masked); "Delete my
   account" (confirm sheet → hard delete user rows + Mongo extractions + push
   subscriptions + Redis keys + an audit_log entry without PII → signed out).
3. A forUser(session) query helper; every account query goes through it.
4. Tests: IDOR — user A cannot read B's quotes/orders/notifications via any route
   (404); CSRF/origin — a cross-origin POST is refused; export contains no other user's
   data; delete removes everything (scan the DB and Mongo for the user id); consent off
   → no nudges, no analytics events.
5. E2E @smoke: persona sign-in → /account → export → delete → signed out.
```
**You should see:** http://localhost:3000/account as Dr. Kavya: her quotes and (after V4) orders. `/account/privacy`: consent toggles, a downloadable JSON, and a delete button that really deletes. Run `demo:reset` afterwards to restore her.
