# Phase V11 — Proof it scales to 1 lakh users

**Why:** "it scales" is a claim; a load test plus a capacity sheet is evidence. Judges remember honest numbers.

**You first:** install k6 → `SETUP_ACCOUNTS.md §9`.

## V11 — Load test + cache metrics + capacity sheet

**Task instructions:**
```
1. load/k6/scenarios.js: browse 60% (/, /products, /products/[id]), quote 25%
   (/api/quote with seeded profiles), checkout + mock pay 10% (demo accounts in a
   dedicated load-test namespace, cleaned afterwards), agent 5% (mocked model flag
   LOADTEST_AI=mock so no quota is burned). Stages: 10 → 50 → 100 virtual users, 2 min
   each. Thresholds: p95 < 800 ms for pages, < 1200 ms for quote/checkout, errors < 1%.
2. Rate limits: run against a load-test allow-list (a header signed with TOKEN_SECRET,
   honoured ONLY when LOADTEST=1 is set on the server) — never weaken the real limits;
   document this.
3. Run (a) locally against npm.cmd run start, and (b) ONE short run (50 VUs, 2 min)
   against the v2 Vercel preview (ask me before running b).
4. Collect: k6 summary, cache hit rate (deep health counters), Postgres/Mongo ops/s
   (Atlas metrics: ask me for a screenshot if needed), function count.
5. Write docs/scale/LOAD_TEST.md (method, results, raw summary) and
   docs/scale/CAPACITY.md: assumptions (1,00,000 users/month, 10% DAU, 15% peak hour,
   ~20 req/session — labelled estimates), measured per-request costs (Redis commands,
   DB queries, AI calls), monthly totals at 1 lakh users vs each free limit, the
   upgrade path and an ESTIMATED monthly cost range (labelled estimate, prices from the
   providers' pricing pages checked today with links).
6. Fix anything the test exposes (N+1 queries, missing indexes, cache misses), then
   re-run.
```
**You should see:** `docs/scale/LOAD_TEST.md` with a results table (for example "100 virtual users, p95 = X ms, errors 0.0%, cache hit 96%"), and `docs/scale/CAPACITY.md` ending with "At 1 lakh users/month the estimated bill is ₹… – ₹…/month (estimate)". These numbers go on a slide.
