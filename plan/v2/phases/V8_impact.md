# Phase V8 — Impact page that moves

**Why:** management judges want to see the business effect. Numbers must move and look alive, while every number stays honestly labelled: **source**, **target** or **simulated**.

---

## V8a — First-party events + rollups

**Task instructions:**
```
1. A tiny client tracker (no third-party script): track(name, props) → POST
   /api/events (batched, sendBeacon on hide), rate-limited, Zod-validated, props
   allow-list (step, segment, lang, productId — never PII). Only when the analytics
   consent is on (guests: a minimal consent banner the first time; default off until
   accepted).
2. Funnel events at landing, advisor start, quote shown, KYC start/pass, order, paid,
   live.
3. The rollups job (V5a route): refresh daily_funnel_stats for today + the last 3 days;
   KPI tiles cached 60 s.
4. Tests: an event without consent → dropped; a props allow-list strips unknown keys;
   rollup counts = raw counts (PGlite).
```
**You should see:** accept analytics, then click through the journey → Drizzle Studio `events` gets new rows; after "Run jobs now", `daily_funnel_stats` updates.

---

## V8b — Dynamic `/impact`

**Task instructions:**
```
Redesign /impact into three clearly separated, labelled sections:
1. "Simulated live" (pill: Simulated): a seeded generator (sim_runs seed) streams
   synthetic leads every 2 s through the funnel using the Conservative target rates;
   an animated funnel, a ticking counter, a Sankey of drop reasons (from
   aggregates.dropReasonsByStage proportions); pause/resume; reduced-motion = no auto
   ticking.
2. "This deployment (Demo data + live)" (pill: Demo data): from daily_funnel_stats
   (seeded 90 days + your real clicks): conversion line over 90 days with the "before
   Sathi / with Sathi (simulated)" boundary marked, segment bars, install-days vs NPS
   curve (aggregates), payment success donut (payments table), today's live orders
   count.
3. "Scenario lab" (pill: Model): sliders — visit drop-off reduction, quote time, KYC
   failure rate, GSTIN-optional uplift → a pure function src/domain/impactModel.ts
   (inputs + aggregates → customers, CAC, lift vs 368 baseline); shows the
   Conservative/Base/Stretch presets matching aggregates.scenarioTable exactly (test
   it).
4. Every chart: a source line under it (aggregates.json / seeded demo data /
   simulated); en-IN number formatting; animated number tickers (Motion); no
   horizontal scroll at 360 px.
5. Tests: impactModel presets reproduce scenarioTable (436/473/580); the simulated
   stream is deterministic for a seed; labels present on every section (component
   test).
```
**You should see:** http://localhost:3000/impact — the top funnel **ticks live** with counters rising; the 90-day chart shows a visible lift after the "with Sathi (simulated)" line; move the sliders → customers and CAC update instantly; the presets show 436 / 473 / 580.
