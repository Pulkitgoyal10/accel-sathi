# Phase V12 — Security pass v2 (red-team everything new) — PLAN FIRST

**Why:** security is the jury's #1 priority, and v2 added accounts, databases, payments, uploads and an agent. Audit it the same way Round 2 audited v1.

## V12 — Red-team, fix, document

**Task instructions:**
```
Act as the Round 2 security judge (see docs/audit/JUDGE_SCORECARD.md method). Local
only; never attack production or shared services beyond the dev branches.
1. Attack and record (docs/audit/V2_SECURITY_AUDIT.md): OTP brute force and
   enumeration (does sign-in reveal whether an email exists?), session fixation,
   CSRF/origin bypass, IDOR on every /api route with an id, mass assignment on
   profile/checkout, price tampering through cart/checkout/payment intent, webhook
   forgery and replay, idempotency races, file upload (type confusion, a huge PDF, an
   SVG with script, prompt injection inside a document image), agent jailbreaks and tool
   abuse, PII in logs/responses/exports/Mongo/Redis, secrets in the client bundle and
   git history, CSP/headers on new pages, rate limits on new endpoints, the TTL and
   delete cascade, the audit chain tamper check, dependency audit (npm audit
   --audit-level=high).
2. Fix every critical/high; medium if under 30 min each; list the rest honestly.
3. Every fixed finding becomes a regression test (tests/security/v2/*).
4. Optional SENTRY_DSN (server only): error capture with PII scrubbing
   (beforeSend strips emails/phones/GSTIN patterns).
5. Update docs/SECURITY.md (no overclaims: "tested", not "secure"; dates; what is NOT
   covered), /trust threat model (STRIDE rows for the new surfaces), JUDGE_QA security
   answers.
```
**You should see:** `docs/audit/V2_SECURITY_AUDIT.md`: a table of attacks → result → fix → test name. `/trust`'s threat model now includes Accounts, Payments, Uploads and Agent rows.
