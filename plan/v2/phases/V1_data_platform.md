# Phase V1 — Data platform: Postgres, MongoDB, cache, big mock data

**Why:** everything in v2 (accounts, carts, orders, notifications, console, impact) needs durable, fast, well-separated storage. This phase builds it once, properly, with tests that run on Windows without Docker.

---

## V1a — Postgres (Neon) + Drizzle + migrations + PGlite tests — PLAN FIRST

**Needs:** `DATABASE_URL`, `DATABASE_URL_UNPOOLED` → `SETUP_ACCOUNTS.md §1`.

**Task instructions:**
```
Read plan/V2_BLUEPRINT.md §3.1 and §11.
1. Add drizzle-orm, drizzle-kit, @neondatabase/serverless, @electric-sql/pglite.
2. src/server/db/schema.ts with ALL tables in blueprint §3.1 (Better Auth tables can be
   placeholders that V3a replaces with the generated schema). Money in integer paise.
   UNIQUE(orders.idempotency_key), UNIQUE(webhook_events.provider_event_id); indexes
   from blueprint §5. Every table that can hold seeded rows gets source text default
   'live'.
3. src/server/db/client.ts: Neon serverless driver with the pooled URL in the app;
   drizzle.config.ts uses DATABASE_URL_UNPOOLED. In tests, a PGlite instance with the
   same migrations (helper tests/helpers/pg.ts).
4. Scripts: db:generate, db:migrate, db:studio (drizzle-kit studio).
5. src/server/db/crypto.ts: encryptPII/decryptPII (AES-256-GCM, key from
   PII_ENC_KEY when present; tests use a fixed test key) + hashLookup (HMAC-SHA256).
   Unit tests.
6. Extend the lint boundary: src/domain may not import drizzle-orm, @neondatabase/*,
   @electric-sql/*, mongodb, better-auth, or src/server/db/**. Extend
   tests/security/boundary.test.ts.
7. Extend check:secrets with patterns for postgres:// and postgresql:// URLs containing
   a password.
Tests: migrations apply cleanly to PGlite; UNIQUE constraints reject duplicates; one
insert/select per table; boundary test.
Extra DoD: npm.cmd run db:migrate succeeds against the Neon dev branch.
```
**You should see:** `npm.cmd run db:studio` opens Drizzle Studio in the browser showing every table (empty). In the Neon dashboard → `dev` branch → Tables, the same tables.

---

## V1b — MongoDB Atlas client + collections + TTL

**Needs:** `MONGODB_URI`, `MONGODB_DB` → `SETUP_ACCOUNTS.md §2`.

**Task instructions:**
```
Read plan/V2_BLUEPRINT.md §3.2.
1. Add mongodb (official driver) and mongodb-memory-server (dev).
2. src/server/mongo/client.ts: one cached MongoClient per instance (global cache for
   dev hot-reload), maxPoolSize 5, serverSelectionTimeoutMS 5000; getDb().
3. src/server/mongo/collections.ts: typed accessors + a Zod schema per collection
   (product_content, doc_extractions, offers, nudge_rules, notification_templates,
   sim_runs). Every write goes through Zod parse.
4. src/server/mongo/indexes.ts + script mongo:indexes: productId unique;
   doc_extractions.createdAt TTL expireAfterSeconds = 30 days; offers.validTo.
5. Tests with mongodb-memory-server: Zod rejects bad docs; the TTL index exists with
   the right expiry; the unique index works.
Extra DoD: npm.cmd run mongo:indexes succeeds against Atlas (accel_dev).
```
**You should see:** Atlas → Browse Collections → database `accel_dev` with the six collections and their indexes (`doc_extractions` shows a TTL index).

---

## V1c — Cache layer + tags + deep health + boundary

**Task instructions:**
```
Read plan/V2_BLUEPRINT.md §4.
1. src/server/cache.ts: cached(key, ttlSeconds, loader, { tags }) with Upstash Redis
   (reuse ONE client per instance; also refactor ratelimit.ts to reuse a single Redis
   + Ratelimit per category instead of building them per request) and an in-memory
   fallback; stampede lock (SET NX PX 3000, waiters retry 50 ms ×10); invalidate(tag)
   deleting all keys for a tag (set per tag); hit/miss counters.
2. Next.js tags: helper revalidateProduct(id) calling revalidateTag and the Redis
   invalidate.
3. GET /api/health?deep=1 (only when the header x-health-token equals a hash of
   TOKEN_SECRET; else 404): postgres ok + latency, mongo ok + latency, redis ok +
   latency, cache hit rate, versions. The normal /api/health is unchanged.
4. Tests: hit/miss, TTL, stampede (10 concurrent misses → loader called once), tag
   invalidation, fallback when Redis is down.
```
**You should see:** with the server running, `/api/health` is still ok; Claude Code shows the deep-health JSON in its report (all three stores "ok" with millisecond latencies).

---

## V1d — Big mock data: seed, reset, report — PLAN FIRST

**Needs:** nothing new (the image source — `PIXABAY_API_KEY` — is used in V2a).

**Task instructions:**
```
Implement plan/v2/MOCK_DATA_SPEC.md completely.
1. Add @faker-js/faker (dev). scripts/seed/: profiles.ts, users.ts, quotes.ts,
   orders.ts, payments.ts, kyc.ts, handoffs.ts, events.ts, content-stubs.ts (Mongo
   placeholder content that V2a replaces), offers.ts, nudges.ts, templates.ts,
   redis-warm.ts; an index.ts orchestrator with --target=dev|prod (prod refuses unless
   ALLOW_PROD_SEED=yes is set in the same command).
2. Every distribution comes from src/data/aggregates.json (import it; no hand-typed
   shares). Orders and quotes are priced ONLY via buildBundle + quote(). Persona
   accounts per the spec, with demo code 246810 working only when OTP_MODE=demo (V3a
   wires it into auth; here, store the personas).
3. Scripts: db:seed, demo:reset (truncate source='seed' + demo-session rows, re-seed,
   clear related Redis keys), seed:report (counts + distribution table).
4. docs/v2/DEMO_PERSONAS.md: the 5 personas, what each shows, the demo code, and where
   to click.
5. tests/seed/*.test.ts exactly as listed in the spec (run against PGlite +
   mongodb-memory-server with a smaller scale factor SEED_SCALE=0.05, plus a check
   that the scale factor doesn't change the shares).
Extra DoD: npm.cmd run db:seed then npm.cmd run seed:report against dev, with the
report pasted in your summary; demo:reset finishes in under 60 s.
```
**You should see:** Drizzle Studio: about 2,000 profiles, 3,000 orders, 400 KYC cases, about 60,000 events. Atlas: offers, templates and nudge rules. The current `/console` live panel now shows recent orders (from the warmed Redis feed).
