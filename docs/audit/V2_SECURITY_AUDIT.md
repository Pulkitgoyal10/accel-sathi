# V2 security audit (task V12)

**Date:** 2026-11-27. **Scope:** the surfaces v2 added (accounts, databases, cart, checkout, mock payments, jobs, uploads, Ask Sathi, console).
**Method:** code review, automated tests on in-process routes (PGlite), and a black-box probe of a local production build
(`npm.cmd run security:probe`). Nothing was run against production or the Vercel preview.
This is a self-review by the team's coding agent. It is **not** an independent audit, and "tested" does not mean "secure".

## Result
- **Critical:** none found.
- **High:** 1 open, accepted for the synthetic demo only (H1, demo sign-in codes).
- **Medium:** 2 found, both fixed with regression tests (F1, F2).
- **Low:** listed under "Open", not fixed.

## Found

| ID | Severity | Finding | Result | Regression test |
|---|---|---|---|---|
| F1 | Medium | A failed database query's error message ends with its parameter values (session tokens, user IDs, encrypted contacts). `logSafe` wrote it to the server log. It also let email addresses and `+91` numbers through. | **Fixed:** parameters, emails and `+91` numbers are redacted. | `tests/security/v2/logRedaction.test.ts` |
| F2 | Medium | `/api/kyc/extract` checked size only through `Content-Length`. A streamed upload without it was read fully into memory before any limit. (On Vercel the platform also caps the body; that was not tested.) | **Fixed:** bytes are counted while reading; over the limit answers 413. | `tests/security/v2/upload.test.ts` |
| H1 | High | With `OTP_MODE=demo` the sign-in code is returned to whoever asks, for **any** email or phone. Anyone who knows an address can open that demo account, including its export. The demo personas' code is public, so anyone can also sign in as the reviewer and act in `/console`. | **Open, by design:** no email or SMS provider is connected. `OTP_MODE=live` issues no codes (sign-in is then unavailable). Acceptable only while all data is made up. Must be closed before any real user. | `tests/security/otp.test.ts` (live mode fails closed) |

## Attacks tried

| Attack | Result | Evidence (test file or probe line) |
|---|---|---|
| OTP brute force | Blocked: 5 tries per code, 10-minute life, single use, limits per contact and per IP | `tests/security/otp.test.ts` |
| Account enumeration at sign-in | Not seen: a known and an unknown contact get the same answer | `tests/security/otp.test.ts` |
| Session fixation | Blocked: the session ID and token change at sign-in | `tests/security/otp.test.ts` |
| CSRF / cross-origin POST | Blocked (403) | `tests/security/csrf.test.ts`, `account.test.ts`, probe |
| Closed Better Auth endpoints | 404 | probe |
| Forged session cookie | 401 | probe |
| IDOR on record routes | Blocked: another user's ID and a made-up ID answer the same | `tests/security/account.test.ts`, `replayAndIdor.test.ts`, `tests/server/payments.test.ts`, probe |
| Reviewer routes as a stranger | 404 | `tests/server/review.test.ts`, `consoleOps.test.ts`, probe |
| Mass assignment (role, price) | Refused or dropped unread | `tests/server/cart.test.ts`, `createOrder.test.ts`, probe (`role` in sign-in → 400) |
| Price tampering: cart, checkout, order, payment | Blocked: every amount is recomputed | `tests/security/orderIntegrity.test.ts`, `tests/server/cart.test.ts`, `createOrder.test.ts`, `payments.test.ts` |
| Webhook forgery and replay | Blocked: signature over raw bytes; an event applies once | `tests/server/payments.test.ts`, `tests/security/replayAndIdor.test.ts`, probe |
| Idempotency races | One order; a different body with the same key gets 409 | `tests/server/createOrder.test.ts`, `orderIdempotency.test.ts` |
| Unsigned or cross-job job calls | 401 | `tests/server/jobs.test.ts`, probe |
| Upload: SVG with script, type confusion, oversized PDF, no `Content-Length` | Refused before the reader runs (F2 fixed) | `tests/security/v2/upload.test.ts` |
| Prompt injection printed on a document | Extra keys dropped; rules decide | `tests/server/kycExtract.test.ts` |
| Agent jailbreak and tool abuse | Allow-listed tools, scoped order lookup, unknown amounts blocked. Scripted model only | `tests/server/agent.test.ts`, `npm.cmd run eval` |
| PII at rest, in logs and in exports | No raw contact or code in tables; export masked; logs redacted (F1 fixed). Mongo extraction fields are masked; Redis was read in code only | `tests/security/otp.test.ts`, `account.test.ts`, `tests/server/kycExtract.test.ts`, `v2/logRedaction.test.ts` |
| Delete cascade and TTL | Delete removes the user's rows and extractions; the TTL index is declared and tested | `tests/security/account.test.ts`, `tests/server/mongo.test.ts` |
| Audit chain tamper | The verifier names the edited or cut row | `tests/server/review.test.ts` |
| CSP and headers on new pages | Nonce-based `script-src`, `frame-ancestors 'none'`, `nosniff` on 10 pages | probe |
| Rate limits, including the load-test header | Limits hold with a forged header; the allow-list needs `LOADTEST=1` and is off in Vercel production | `tests/security/v2/loadtestBypass.test.ts`, probe |
| Secrets in client bundles | None found | `npm.cmd run check:secrets` |
| Secrets in git history | One pattern match, a placeholder connection string in `plan/v2/SETUP_ACCOUNTS.md`; no real `.env` file tracked. Pattern search only (Google API keys, Postgres and Mongo URLs) | `git log --all -G…` |
| Dependencies | `npm audit --audit-level=high`: 0 high, 0 critical. Moderate advisories remain (6 without dev dependencies, 15 in all) | `npm audit` on 2026-11-27 |

## Open (low, not fixed)
- `/api/break-it/replay-webhook` adds one `webhook_events` row per call (rate limited per IP, so slow growth is possible).
- `/api/jobs/run` is open to anyone in demo mode. It does only what the schedules would do, plus one step for the caller's own orders.
- The per-contact sign-in limit lets someone who knows an address lock its owner out for 15 minutes.
- A signed-in user who knows another browser's push endpoint (a secret URL) could take over that subscription.
- Guests can create advisor hand-off rows (fixed text only, rate limited).
- The deep-health token is a fixed hash of `TOKEN_SECRET` and changes only when the secret does.
- Rate limits fall back to per-instance memory if Redis fails.
- R-6 from Round 2 (a consent token can place more than one order) was not re-tested here.

## Not covered
Production and the Vercel preview; real Upstash behaviour; the live Gemini models against jailbreaks; load-based
denial of service; a real phone; a third-party penetration test; optional Sentry error capture (skipped, so there is
no external error reporting).
