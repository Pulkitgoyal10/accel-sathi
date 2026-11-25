# Phase V10 — Console, WhatsApp and Trust on real data (COULD)

**Why:** it shows the other side of the business (agents, reviewers, management) and a second channel, all running on the same engine.

---

## V10a — Console on real data

**Task instructions:**
```
/console (reviewer role for actions; the public demo panel stays):
tabs: Review queue (V7b) · Handoffs (claim → resolve, PII-free briefs) · Orders
(live table, filter by status/segment, stuck-in-PENDING highlight) · Payments
(failures with a "send retry link" action → notification) · Demand (existing live
feed + popularity bars). KPI tiles cached 60 s. Every action → audit_log.
Tests: role checks; actions write audit + notifications; KPIs = SQL counts.
```
**You should see:** as Arjun, `/console` looks like an operations dashboard: queues with counts, a live orders table, failed payments with a "Send retry link" button.

---

## V10b — WhatsApp parity + Trust upgrades + 2 new attacks

**Task instructions:**
```
1. /whatsapp: the same agent (V6) and the same APIs/tokens through the chat skin:
   quote → save (demo code) → checkout → mock pay → tracker cards; still labelled
   Simulated (not the Meta API).
2. /trust: a data map (what lives where: browser / Redis / Postgres / Mongo, retention,
   encryption), the audit-chain status, the AI eval rate, consent model, links to
   Privacy Center, /verify, /break-it.
3. /break-it: A5 "Read someone else's order" (IDOR → not found) and A6 "Replay a
   payment webhook" (→ ignored, no second capture), same card style and
   Blocked/Unexpected/Could-not-run states.
Tests: A5/A6 component + route tests; WhatsApp E2E happy path @smoke.
```
**You should see:** `/whatsapp`: a full chat that ends with a paid order card. `/trust`: a data map. `/break-it`: six attack cards, all **Blocked**.
