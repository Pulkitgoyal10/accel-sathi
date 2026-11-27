# Load test (task V11)

**Date:** 2026-11-27. **Tool:** k6 2.4.0. **Script:** `load/k6/scenarios.js`.

## What was tested, and what was not
- A production build (`npm.cmd run start`) on **one Windows laptop**, which also ran k6.
- Databases: the **dev** Neon Postgres (region ap-southeast-1) and dev MongoDB Atlas, over the internet.
- **No Redis** locally: cache and rate limits used the in-memory fallback.
- The AI model was **mocked** (`LOADTEST_AI=mock`), QStash publishing was off, payments are the mock bank.
- The **Vercel preview was not tested** (decided for this round). These are not production numbers.

## Method
- Mix per iteration: browse 60% (`/`, `/products`, `/products/[id]`), quote 25%, checkout and mock payment 10%, Ask Sathi 5%.
  With 1 to 2 s of think time. Checkout is several requests, so it is 19% of all requests.
- Stages: 10, then 50, then 100 virtual users, 2 minutes each, with 10 s ramps.
- Checkout used 100 accounts, `loadtest-<n>@load.test`, deleted afterwards (`npm.cmd run loadtest:clean` removed 101,
  including the one used to count queries).
- **Rate limits were not lowered.** A server started with `LOADTEST=1` gives a request that carries an HMAC of
  `TOKEN_SECRET` its own per-IP bucket (`src/server/loadtest.ts`). Without `LOADTEST=1`, or on a Vercel production
  deployment, the header does nothing (`tests/security/v2/loadtestBypass.test.ts`). Per-contact sign-in limits stayed on.

## Results

**100 virtual users peak, 16,708 requests (42 per second on average over the whole run), errors 0.0%,
all 16,708 checks passed. 585 orders placed and paid.**

| Requests | p50 | p95 | p99 | Limit (p95) | Result |
|---|---|---|---|---|---|
| Pages | 33 ms | **113 ms** | 167 ms | 800 ms | pass |
| Quote | 9 ms | **33 ms** | 52 ms | 1,200 ms | pass |
| Checkout and payment steps | 872 ms | **1,370 ms** | 1,460 ms | 1,200 ms | **missed by 170 ms** |
| Ask Sathi (mocked model) | 227 ms | **297 ms** | 342 ms | 3,000 ms (set here; the task gives none) | pass |
| Errors | | | | below 1% | pass: 0 failed |

The percentiles cover the whole run, not the 100-user stage alone.

Summary file: `docs/scale/raw/load-summary.json`.

## Store operations per request
Measured one request at a time (`npm.cmd run loadtest:costs`), after taking away the health check's own
1 Postgres query and 2 Mongo commands. Times are from the same run.

| Request | Postgres queries | Mongo commands | Time |
|---|---|---|---|
| `/`, `/products`, `/products/[id]` (warm) | 0 | 0 | 41 to 48 ms |
| `/api/quote`, `/api/consent`, `/api/agent` (mocked) | 0 | 0 | 11 to 16 ms |
| Send sign-in code | 4 | 0 | 383 ms |
| Verify code | 14 | 0 | 1,317 ms |
| Add to cart (signed in) | 9 | 0 | 824 ms |
| Checkout review | 8 | 0 | 1,110 ms |
| Place order | 8 | 0 | 838 ms |
| Mock payment and webhook | 10 | 0 | 1,114 ms |

Over the whole load run: about 21,650 Postgres queries and 11 Mongo commands.

**App cache counters:** 12 hits, 40 misses, 11 loads (23%). This is **not** a useful hit rate: pages are mostly served
from Next's own cache or process memory, so this counter was used only 52 times. The better evidence is that warm pages
made 0 database queries and Mongo saw 11 commands in 16,708 requests. A Redis hit rate was **not measured**.

## What the test showed
1. **Checkout misses its limit because of network round trips.** Each step makes 8 to 14 queries mostly one after
   another, and each took roughly 90 to 140 ms from this laptop to Singapore. Pages and quotes, which make no
   queries, are fast. Latency stayed in the same range one request at a time as under load, so this is distance,
   not saturation.
2. **Action before launch:** run the Vercel functions in the same region as Neon (Singapore, `sin1`). The repo has
   no `vercel.json`, and the project's dashboard setting was **not checked**. At an assumed 5 ms per query, a
   10-query step would spend about 50 ms on the database (**estimate, not measured**). Then run the preview test.
3. Not changed in this round: cutting repeated session lookups in checkout (some steps read the session twice).
   The payment and order code was left as security-tested. The test was **not re-run** after any change.
4. The mocked Ask Sathi calls still count against `AI_DAILY_CAP` (300). After 300, 177 log lines show the template
   fallback working.

5. **Cleanup gap, found after the run:** deleting the load-test accounts left 988 unsent order messages in the
   `outbox` table of the dev database, which made the next "Run jobs now" too slow for its end-to-end test. Those
   rows were deleted and `loadtest:clean` now removes them first. Account deletion in the product also leaves such
   rows (they hold an order ID only); that was not changed.

## Run it again
```powershell
$env:LOADTEST="1"; $env:LOADTEST_AI="mock"; $env:GEMINI_API_KEY=""; $env:QSTASH_TOKEN=""; npm.cmd run start
```
```powershell
npm.cmd run loadtest
```
```powershell
npm.cmd run loadtest:clean
```
A first smoke run on 2026-11-27 reached an older server that was still on port 3000, so it ran without the mock
settings (it may have used a little Gemini and QStash quota). It is not part of these results.
