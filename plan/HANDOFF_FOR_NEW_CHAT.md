# Handoff — Accel Sathi (continue in a new chat)

**Written 2026-11-25 23:45 IST.** Read this first. It summarises a long planning chat so the next one can continue without re-deriving anything.

## 1. The project
- **Event:** Airtel SYNC / YTL Hackathon 2026, Enterprise Track A "Project Udyam Digital". Team Mighty Rabbits. Jury priorities: **1) Security, 2) Dynamicity.**
- **Problem:** Airtel Accel Business converts 7.4% of SMB leads (368 / 5,000). Leaks: L1 visits, L2 slow quote, L3 KYC paperwork, L4 GSTIN gate, L5 no visibility (~17.6 days to install), L6 language.
- **Product:** "Accel Sathi", a mobile-first, Hindi-first Next.js site. Journey S1 GSTIN (optional) → S2 AI advisor → S3 one price + "Why this one?" receipt → S4 KYC → S5 tracker. Pages: /browse, /trust, /console, /impact, /whatsapp, /verify, /break-it, /docs/api.
- **Repo:** `C:\dev\accel-sathi` (Windows, PowerShell, `npm.cmd`/`npx.cmd`). Production: `https://accel-sathi-pkwc.vercel.app`. The user works in the **Claude app → Code tab** (Claude Code), one task per session.
- **Current stack:** Next.js 15, React 19, TypeScript, Tailwind 4, Zod, Gemini (`@google/genai`), jose tokens, Upstash Redis, Web Speech API, Vitest, Playwright, Recharts, Vercel. No database yet.

## 2. What has been done (history)
| Round | Plan file | Result |
|---|---|---|
| 1 | `plan/BUILD_PLAN.md` (T1–T11) | Done. Gate zero, **TOPSIS bundle fix** (a kirana used to get 7 products at ₹9,786; now 1 broadband + 1 line), "Why this one?" receipt, rule registry + lint boundary + decision trace, /browse, live console feed, idempotency, judge MCP server, /docs/api |
| 2 | `plan/BUILD_PLAN_2.md` (R1–R7, R-final) + `docs/audit/*` | Judge audit found a **critical ₹1 order tamper**, wrong add-on buttons, Hindi gaps, overclaims → all fixed: server recompute + signed quote, /verify, /break-it. **Done on branches; was NOT yet merged to `main`** as of the last check |
| 3 | `plan/BUILD_PLAN_3.md` | Customer-experience round, planned (E1 = phone Back-button fix). Mostly superseded by v2; E1 folded into v2 task V0b |
| Mentor | `plan/ROUND3_MENTOR_PROMPTS.md` | Prompts to turn a mentor recording (via aistudio.google.com) into `docs/mentor/MENTOR_FEEDBACK.md` and a plan. Status unknown; no `docs/mentor/` existed at the last check |
| v2 | `plan/V2_BLUEPRINT.md` + `plan/v2/*` | **ACTIVE.** Full replatform plan written; no v2 task started yet |

Status of record: `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` (414 unit + 63 E2E passing at Round 2).

## 3. The v2 plan (what the user wants now)
The user asked for a full product, not "a simple React site":
- scale to 1 lakh users, proper caching
- Postgres (customer/relational) + MongoDB (documents, content, changing data)
- progressive login/sign-up after some steps, with nudges
- a guarded Gemini AI agent that stays on topic
- mock payments
- Amazon-style UX (offers, notifications)
- a dynamic Impact page
- product details and pictures
- 3D and animation
- every header page working properly

**Stack chosen (blueprint §1):**
- keep Next.js, Tailwind, Zod, Gemini, Upstash, Vitest/Playwright
- **add** Neon Postgres + Drizzle (+ PGlite for tests); MongoDB Atlas free (+ memory server for tests, TTL indexes); a layered cache (`cached()` + tags + stampede lock)
- Better Auth (anonymous → email OTP / demo code → linked); Resend; Web Push (VAPID); Upstash QStash + outbox
- a mock payment adapter + HMAC webhook
- shadcn/ui, Motion, three + @react-three/fiber + drei, vaul, sonner, embla, cmdk, Fuse.js, TanStack Query, react-hook-form
- k6 for load tests; Sentry (server only); first-party analytics

**Key decisions and principles:**
- **Freeze first:** merge Round 2 → `main`, tag `v1-demo-stable`; build v2 on branch `v2` with Vercel previews; `main` only changes in V0a and VFINAL after the user types "go".
- Principle changes from "Forget" to **"Guest by default, remembered only with consent, forgotten on request"** (needs the AGENTS.md rewrite in V0b; team decision D1).
- **Prices and eligibility stay in code-reviewed catalogue + pure rules (`src/domain`)**, never in DB rows; every order and payment recomputes.
- The AI never decides; read-only tools; 5 guardrail layers; 60+ eval cases.
- Free tiers can't carry 1 lakh users. Prove the architecture with k6 + `docs/scale/CAPACITY.md` (estimated bill), and be honest.
- Mongo free tier is 0.5 GB / 100 ops/s, so it always sits behind the Redis cache.
- Mock data is synthetic, deterministic, grounded in `src/data/aggregates.json`, and labelled "Demo data"; `demo:reset` restores it.

## 4. The execution kit (in the repo)
```
plan/V2_BLUEPRINT.md      architecture, data model, caching, scale, auth, AI, payments, UX, 3D, security, phases, decisions
plan/v2/README.md         how to use the kit, loop, cut lines, recovery prompts
plan/v2/PROGRESS.md       36 tasks V0a → VFINAL in order (deps, Plan mode, cut line, hours, needed env vars)
plan/v2/MASTER_PROMPT.md  session prompt: build → CHECKS → run site + smoke + screenshots → commit → merge into v2 → push
plan/v2/v2-task.md        slash command (/v2-task <ID>); copy to .claude\commands\ (remote tools can't write .claude)
plan/v2/SETUP_ACCOUNTS.md free accounts: Neon §1, Atlas §2, Pexels §3, auth/Resend §4, payment §5, QStash §6, VAPID §7, Gemini §8, k6 §9, Sentry §10, Vercel prod §11
plan/v2/MOCK_DATA_SPEC.md 2,000 businesses, 3,000 orders/90 days, 400 KYC cases, 150 handoffs, ~60k events, 25 rich products, 5 personas (demo code 246810)
plan/v2/phases/*.md       14 phase files (V0 … VFINAL); several tasks per file
CLAUDE.md                 points Claude Code at plan/v2/
```
**Cut lines (estimates):** A core ≈ 41 h (V0, V1, V2, V3, V4, V6, V9a–c, V11, V12, VFINAL) · B ≈ 54 h (+ V5, V7, V8) · C ≈ 66 h (+ V10, V9d).

## 5. Where things stand right now
- The kit files are written into the repo but **not yet committed**. The user should run:
  ```powershell
  cd C:\dev\accel-sathi
  New-Item -ItemType Directory -Force .claude\commands
  Copy-Item plan\v2\v2-task.md .claude\commands\v2-task.md -Force
  git add plan .claude CLAUDE.md
  git commit -m "Add v2 execution kit"
  git push
  ```
- **Next task:** `/v2-task V0a` (freeze + tag + create the `v2` branch).
- **Open questions for the user:** hours left until judging (picks cut line A/B/C); approve the new principle D1; present v1 or v2 if v2 isn't gated in time; images DECIDED: Pixabay API (key in .env.local as PIXABAY_API_KEY; Pexels didn't issue a key).
- **Offered but not done:** split the phase files into one file per task (36 numbered files).

## 6. How the user likes to work
- Wants **ready-to-paste prompts** and **md files in the repo**, step by step, with what they must do themselves (free tools only) and what they should see on the site after each step.
- Wants Claude Code to **commit and push after each task** and re-run the site.
- Writes informally with typos; prefers short, direct answers with exact commands (PowerShell).
- Has a Claude Pro plan; uses the Claude app's Code tab; Gemini key from aistudio.google.com.
