# Phase V5 — Background jobs and notifications

**Why:** real products keep users informed without them calling support (leak L5). Jobs run in the background, so pages stay fast.

---

## V5a — Outbox relay + QStash jobs + order progression — PLAN FIRST

**Needs:** `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` → `SETUP_ACCOUNTS.md §6`.

**Task instructions:**
```
1. /api/jobs/* routes verified with the QStash signature (reject unsigned), each
   idempotent: outbox-relay (claim unpublished rows FOR UPDATE SKIP LOCKED LIMIT 100,
   run handlers, set published_at), expire-pending (V4c function), progress-orders
   (moves PAID → CONFIRMED → INSTALLING → LIVE on the simulated clock from
   computeTrackerTimeline, writing order_events), rollups (V8a fills), retention
   (delete anonymous users idle > 30 days; Mongo TTL handles extractions).
2. After a commit that writes outbox rows, publish a QStash message to outbox-relay
   (best effort); a QStash schedule every minute as a safety net (a setup script
   prints the schedules to create, or creates them via the API).
3. Local/dev: without a public URL, the demo drawer button "Run jobs now" calls the
   handlers directly (dev only).
4. Handlers: OrderCreated/PaymentCaptured/StatusChanged → notifications rows (V5b
   renders), demand feed event (existing demandSignal), popularity.
5. Tests: unsigned job call → 401; the relay processes each row exactly once (two
   concurrent relays); progression follows the timeline; retention deletes only idle
   anonymous users.
```
**You should see:** pay an order → press "Run jobs now" a few times (or wait on the preview) → `/order/[id]` moves PAID → CONFIRMED → INSTALLING with timestamps (Simulated clock label).

---

## V5b — Notifications: bell, Web Push, email

**Needs:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` → `SETUP_ACCOUNTS.md §7` (Claude Code generates them locally and tells you what to copy to Vercel).

**Task instructions:**
```
1. Bell in the header + /account/notifications: unread badge, list grouped by day,
   mark read / all read, deep links; TanStack Query polling every 20 s (pauses when
   hidden).
2. Templates from Mongo notification_templates (en/hi/pa) rendered by a pure function.
3. Web Push: a service worker push handler; a permission prompt ONLY after the first
   order or saved quote, with a pre-prompt sheet explaining why; subscriptions stored
   with consent; unsubscribe on consent withdrawal or account delete; web-push sending
   from the outbox handlers.
4. Email via Resend when RESEND_API_KEY is set and the user consented (order
   confirmation, payment failed, KYC needs attention); otherwise skipped silently.
5. Kinds: quote saved/expiring, payment success/failed (retry link), KYC needs
   attention (fix-it reason), install milestones, offer reminders (marketing consent
   only).
6. Tests: no notification sent without the matching consent; templates exist for every
   kind × 3 locales; push subscribe/unsubscribe lifecycle (mock web-push); unread count
   correct.
```
**You should see:** sign in as Dr. Kavya → the bell shows unread notifications. Place an order → allow notifications → run jobs → a **phone-style push notification** pops up ("Installation scheduled").
