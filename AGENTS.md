# Accel Sathi — rules for every agent working in this repo

PROJECT: Hackathon prototype "Accel Sathi" for Airtel SYNC | YTL Hackathon 2026, Track A "Project Udyam Digital". A mobile-first, Hindi-first, GSTIN-optional journey for Indian small businesses to find a telecom bundle, see one transparent price, complete business KYC and track installation. All data is fictional.

PRINCIPLE: EXPLAIN, DECIDE, REMEMBER ONLY WITH CONSENT.
1. Explain: the LLM only converts user text into a schema-checked structured object and explains results in en/hi/pa. It never sets price, eligibility or KYC outcomes. It has no tools that change state.
2. Decide: pure TypeScript rules in src/domain decide everything. Same input gives same output, and every output carries rule IDs and a plain-language reason. Prices and eligibility come only from the catalogue + rules, never hard-coded product lists. Every order and payment recomputes them.
3. Remember only with consent:
   - Guest by default. An account is offered, never forced before checkout. The whole journey up to a price works without one.
   - Minimal PII. Phone and email are encrypted at rest, with a separate hash for lookup. GSTIN is stored masked (first 2 + 9 bullets + last 4) plus a hash, never in full.
   - Every stored purpose has a consent record in the consent ledger (what, why, when, version, withdrawn or not). No consent, no storage.
   - The user can export and delete their data from the product, and deletion is real.
   - Documents are never stored as images. Only extracted fields are kept, and they auto-expire after 30 days.
   - Orders and consent receipts are still signed, expiring tokens. Anything not covered by a consent purpose stays in the browser tab.

NON-NEGOTIABLE
- TypeScript strict. No "any" unless justified in a comment. Zod validate every API input and output.
- Never commit or deploy data/raw, source/, smb_leads.csv, or any .env file. The leads file is used only offline to produce aggregates.
- Never invent numbers. Business figures come from src/data/aggregates.json or are labelled "target" or "estimate".
- Registries are server-only. No list, search or export endpoint. One exact ID per request. Identical response shape and timing class for valid, invalid, unknown and blocked IDs.
- Mask identifiers everywhere: GSTIN shown as first 2 + 9 bullets + last 4; signatory ID last 4 only. Show TRADE name, never legal/proprietor name, on near-match screens.
- Never log request bodies or stored PII. Use logSafe() that redacts. No stack traces to clients.
- AI input: max 500 chars, after a PII scrubber (phones, emails, PAN, GSTIN, Udyam, Aadhaar-like numbers, any 9+ digit run). AI output: JSON validated by Zod, max 400 tokens. If AI fails or limits hit, use template responses.
- API keys only in server env vars. Nothing secret in client bundles. No third-party scripts, analytics or remote fonts (self-host with next/font).
- "Today" for date checks is 2026-07-15 (env DEMO_TODAY). Address proof must be 90 days old or less.
- Everything simulated must be tagged "Simulated" on screen: registries, OCR, DigiLocker, e-sign, OTP, WhatsApp, UPI autopay, tracker clock.
- A visible banner: "Demo with synthetic data. Please do not type real personal or business details."
- No fake claims. Do not invent numbers. Every number on /impact comes from scripts/build-aggregates.ts, or is labelled "target".
- Do NOT copy code from GPL projects (ERPNext, India Compliance). Ideas only.

DATA STORES (v2)
- Postgres is the system of record: accounts, consent ledger, orders, extracted KYC fields, audit.
- Mongo holds documents and content: catalogue content, copy, document-extraction results with TTL.
- Redis is cache and limits only: rate limits, idempotency, short-lived sessions. Never the source of truth.
- Secrets live only in .env.local (git-ignored) and Vercel env vars. Never in code, logs, client bundles or commits.
- All demo data is labelled source='seed' in the database and "Demo data" on screen. Seed rows must be distinguishable from real ones and removable in one command.

UI
- Mobile-first: design for 360 to 430 px width first, then tablet, then desktop. No horizontal scroll at any width. 44 px minimum tap targets. Use dvh not vh. Respect safe-area insets. Sticky bottom primary button on mobile. Correct input types (inputmode, autocomplete). Visible focus states. WCAG AA contrast. Respect prefers-reduced-motion.
- Theme "Sathi": ink #0F1A2E, brand red #E4002B, red tint #FDECEF, background #F4F5F8, card #FFFFFF, muted #5B6475, border #E3E6EC, success #12805C, warning #B7791F, danger #C62828. Cards radius 16, buttons radius 12. en-IN number format (lakh/crore grouping), rupee symbol.
- Languages: English, Hindi, Punjabi (UI + AI + templates). Fonts: Inter, Noto Sans Devanagari, Noto Sans Gurmukhi via next/font. Hindi/Punjabi strings must be listed in docs/I18N_REVIEW.md for human review.
- Status pills: Valid, Incomplete, Needs confirmation, Failed, Human review. Always include loading, empty and error states.

WORKFLOW
- One prompt at a time. Write a short plan, implement, run typecheck + lint + tests, then summarise what changed and what remains. Do not start the next phase unprompted.
- Commit-sized changes. Add or update tests with every rule change.
- When unsure about a library API, read its current docs instead of guessing.
- Windows host: use cross-platform Node scripts, not bash-only commands.
