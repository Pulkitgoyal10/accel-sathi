# Accel Sathi — 2-Day Playbook (Claude app)

Follow this file from top to bottom. Each step says **what you do** and gives **what you paste** into Claude. The checkboxes in `plan/BUILD_PLAN.md` stay the record of what's done; Claude ticks them only when every check passes.

Repo: `C:\dev\accel-sathi`

---

## 0. How to use the Claude app for this

1. Open the **Claude desktop app** and go to the **Code** tab (this is Claude Code inside the app).
2. Choose the folder **`C:\dev\accel-sathi`** and run it **locally** on your computer, not in the cloud. It needs your `.env.local`, `node_modules` and Playwright browsers.
3. **One task = one new session.** Start a fresh session for each task so old context doesn't confuse it.
4. When Claude asks permission to run a command (npm, npx, git), read it and allow it. Refuse anything that deletes files outside the repo, force-pushes, or prints `.env.local`.
5. For tasks marked **PLAN FIRST**, switch the session to **Plan mode** before pasting the prompt (the mode selector near the message box, or Shift+Tab). Switch back after you approve the plan.

> This needs the **Code** tab. A normal chat can't run your tests. If you don't see Code, update the app and sign in with your Pro account. As a fallback, install Claude Code in PowerShell (`npm install -g @anthropic-ai/claude-code`, then `claude` inside the folder). The prompts are the same.

---

## 1. The 2-day schedule

| When | Do | Done = |
|---|---|---|
| **Day 1** 14:00 | Setup (section 2) | Plan files committed and pushed |
| Day 1 14:30 | **T1** Gate zero | Secret scanner + mobile E2E green |
| Day 1 16:30 | **T2** TOPSIS bundle fix (PLAN FIRST) | A kirana gets 1 broadband + 1 line |
| Day 1 20:00 | **T3** "Why this one" receipt | Receipt shows the comparison |
| Day 1 22:00 | You: phone test + rough rehearsal (15 min) | Stop coding for the night |
| **Day 2** 09:00 | **T4** Rule registry + security boundary (PLAN FIRST) | `/trust` shows the live rule table |
| Day 2 12:00 | **T5** Deploy + production test | Prod URL passes mobile E2E |
| Day 2 13:30 | **T6** `/browse` GST-free | 15/25 split shown |
| Day 2 15:30 | **T7** Live console feed (PLAN FIRST) | An order appears live on `/console` |
| Day 2 18:00 | **Decision point** (section 5) | T8 / T9, or stop |
| Day 2 19:30 | **T11** Final verification + docs | Status file is honest |
| Day 2 20:30 | **CODE FREEZE.** Redeploy, then rehearse | — |
| **Day 3** (judging) | No code. Rehearse, warm up the URL, present | — |

**If you fall behind:** T1–T5 plus T11 is a complete, winning build. Drop T6, then T7, before you ever skip T11.

---

## 2. Setup (once, about 20 minutes)

### You do, in PowerShell
```powershell
cd C:\dev\accel-sathi
New-Item -ItemType Directory -Force .claude\commands
Copy-Item plan\next-task.md .claude\commands\next-task.md
git add CLAUDE.md plan .claude
git commit -m "Add build plan and playbook"
git push
```

### You do, in the browser
- [ ] Vercel project linked to the GitHub repo.
- [ ] Vercel → Settings → Environment Variables:
  - `TOKEN_SECRET` (Sensitive)
  - `DEMO_TODAY=2026-07-15`
  - `NEXT_PUBLIC_DEMO_MODE=true`
  - `GEMINI_API_KEY` (Sensitive)
  - `GEMINI_MODEL`
  - `AI_DAILY_CAP`
  - `UPSTASH_REDIS_REST_URL`
  - `UPSTASH_REDIS_REST_TOKEN` (Sensitive)
- [ ] Free Upstash Redis database at upstash.com, if you don't have one. Put the same two Upstash values in `.env.local` too.

---

## 3. The master prompt

**Paste this at the start of every new session**, then paste the task line it asks for, for example `Task: T2`.

```
You are working in C:\dev\accel-sathi (Windows, PowerShell). Read, in order:
CLAUDE.md, AGENTS.md, plan/1_PROBLEM_AND_SOLUTION.md,
plan/2_SOLUTION_BUILT_AND_VALIDATED.md, plan/BUILD_PLAN.md.

Rules for this session:
1. Do exactly ONE task: the one I name below. If I don't name one, pick the first
   unchecked task in plan/BUILD_PLAN.md whose dependencies are all checked, and tell me
   which.
2. Check its dependencies are ticked in BUILD_PLAN.md. If not, stop and tell me.
3. Run `git status`. If the tree is dirty or an unmerged task/* branch exists, stop and
   tell me. Otherwise: git switch main; git pull; git switch -c task/<ID>-<short-name>
4. Follow that task's Prompt in plan/BUILD_PLAN.md exactly (I may also paste it below).
   If it says PLAN FIRST, show the plan and wait for my "go".
5. Use npm.cmd / npx.cmd. Run the task's full Definition of Done. Never delete, skip or
   .only a test. If you change a test expectation, list it as old → new with the reason.
6. All green → tick the box in plan/BUILD_PLAN.md, update
   plan/2_SOLUTION_BUILT_AND_VALIDATED.md as the task says, and commit with
   "Complete <ID>: <name>". Don't merge to main. Don't push.
   Any red → commit "WIP <ID>: <what's left>" on the branch, stop, and report the exact
   failing command and output.
7. Never invent numbers. Never print or commit .env.local values.
8. Final report, in this order: DoD results (one line per command), files changed,
   test expectations changed (old → new), what I should check by eye in the browser,
   and the exact merge commands.
```

(If you installed the slash command in setup, typing `/next-task` does the same thing.)

---

## 4. The tasks — what to paste and what to do

Every task follows the same pattern:
**new session → master prompt → task block below → wait → review (section 6) → merge.**

The full task prompts also live in `plan/BUILD_PLAN.md`. The blocks below are the same text, so you can paste them directly.

---

### T1 — Gate zero (Day 1, about 2 h)

**Paste after the master prompt:**
```
Task: T1 — Gate zero.

1. scripts/check-secrets.mjs: the UPSTASH_TOKEN long-token pattern false-positives on
   git-tracked docs/lighthouse-*.json (base64 screenshots). Exclude ONLY files matching
   docs/lighthouse-*.json from ONLY that pattern. They must still be scanned for the
   GEMINI_API_KEY pattern. Don't loosen anything else.
2. Run npm.cmd run build, then:
     npx.cmd playwright test --project="Mobile-390x844" --project="Mobile 360x800"
   Fix real failures in app code. If a test asserts something this repo intentionally
   changed, fix the test and list it as old → new. Then run --project="Desktop-1280x800".
   If Playwright browsers are missing, run npx.cmd playwright install chromium first.
3. Run CHECKS: typecheck, lint, test, build, check:secrets.
4. In plan/2_SOLUTION_BUILT_AND_VALIDATED.md section 1, set E2E and Secret scanner to
   VALIDATED with real pass counts and today's date.

DoD: all CHECKS pass, plus
npx.cmd playwright test --project="Mobile-390x844" --project="Mobile 360x800" --project="Desktop-1280x800"
```
**You then:** review and merge (section 6).

---

### T2 — Fix bundle selection with TOPSIS (Day 1, about 3 h) — PLAN FIRST

**Why:** a kirana asking for connectivity currently gets 3 broadband plans + 2 postpaid plans (₹9,786/mo; typical spend is ₹2,505), and a clinic gets the identical bundle.

**Switch to Plan mode, then paste:**
```
Task: T2 — Fix bundle selection with TOPSIS ranking. PLAN FIRST.
Read src/domain/bundle.ts, eligibility.ts, catalogue.ts, src/server/data/catalogue.json,
scripts/build-data.ts, scripts/compute-bundle-results.ts, tests/domain/bundle.test.ts,
src/app/api/advisor/route.ts and src/app/api/quote/route.ts. Show me a plan; wait for go.

0. REPRODUCE FIRST: add a failing test — profile {cityTier:2, employeeCount:5,
   numSites:1, hasGstin:false, gstinStatus:null, segment:"micro"}, needs
   {categories:["Connectivity"]} → assert at most one product per slot. Confirm it fails.

1. SLOTS AS DATA: add "slot" to every product in catalogue.json, to the Product type and
   to parseCatalogue (default = productId). If scripts/build-data.ts regenerates the
   catalogue, add it there too.
   broadband: P01 P02 P03 P04 P05 P06 | mobile: P07 P08 | failover: P09 | sdwan: P10 |
   static_ip: P11 | telephony: P12 | tollfree: P13 | sms: P14 | whatsapp: P15 |
   email: P16 | backup: P17 | website: P18 | pos: P19 | endpoint: P20 | firewall: P21 |
   wifi: P22 | cctv: P23 | iot: P24 | fleet: P25

2. NEW src/domain/ranking.ts (pure, sync, imports only types from ./catalogue):
   export const TOPSIS_WEIGHTS = { price: 0.35, segmentFit: 0.30, installSpeed: 0.20,
     popularity: 0.15 } as const;
   price COST = unit monthly price x quantity; segmentFit BENEFIT = 1 if targetSegments
   includes profile.segment else 0; installSpeed COST = typicalInstallDays; popularity
   BENEFIT = popularity[productId] ?? 0 (passed in, no Redis here).
   Vector normalisation → weighted → ideal/anti-ideal → closeness = d-/(d+ + d-).
   Zero-norm column contributes 0; a single alternative gets 1; d+ + d- = 0 gives 0.5.
   Sort by closeness desc, then productId asc. Return { productId, closeness, rank,
   breakdown:{[criterion]:{raw, weighted}} }.

3. bundle.ts, CATEGORY MODE ONLY (recipeName / explicit productIds unchanged):
   eligibility unchanged → group eligible products by slot → slot with 2+ products: keep
   the TOPSIS #1 → slot with 1 product: keep it only if no segment is given or the product
   targets the segment, else add it to notSelected. Optional new BundleResult fields:
   ranking?: Record<slot, RankedAlternative[]>, notSelected?: {productId, productName,
   reason}[]. BundleOptions gets popularity?: Record<string, number>. item.reason becomes
   a deterministic sentence from the breakdown (no AI). requires_one_of auto-add still
   works.

4. TESTS — tests/domain/ranking.test.ts, hand-computed:
   A: price 1000, segFit 1, install 5, pop 10 | B: 2000, 1, 3, 30 | C: 1500, 0, 7, 20
   Expected closeness A 0.7343, B 0.6517, C 0.2399 (toBeCloseTo 3), order A, B, C.
   Also: weights sum to 1; single alternative → 1; all identical → 0.5 with id tiebreak;
   no NaN.
   Bundle (popularity 0): micro Connectivity → P04 (1.0 vs P01 0.7338, P02 0.0) + P07
   only, no P08/P09/P11. Same profile as prof with GSTIN Active → includes P09 and P11, so
   it differs from micro.
   If your math disagrees, show the arithmetic. Don't re-fit the test.

5. Fix older tests whose totals changed (old → new). Re-run scripts/compute-bundle-results.ts
   with npx.cmd tsx if it regenerates docs/BUNDLE_RESULTS.md, and commit that file.
6. plan/2_SOLUTION_BUILT_AND_VALIDATED.md: add a Ranking row; note that deck prices must
   be re-reconciled.

DoD: CHECKS + npm.cmd test -- ranking bundle
```
**You then:** read the plan. Check it says "only category mode changes" and "eligibility untouched", then reply `go` and switch back to normal mode. After green, open `npm.cmd run dev`, go through `/journey` as a kirana, and confirm a short bundle and a sensible price.

---

### T3 — "Why this one" receipt (Day 1, about 2 h)

**Paste after the master prompt:**
```
Task: T3 — "Why this one" receipt + segment spend context.
Read src/components/journey/Step3Quote.tsx, src/components/ui/ReceiptCard.tsx,
src/i18n/*.json, src/lib/i18n.ts, src/data/aggregates.json (segmentTable).

1. In the S3 receipt, for each item that won a slot with 2+ options, add a collapsible
   "Why this one?" row (44 px tap target, keyboard accessible) showing the other options
   with raw price, install days and segment fit, plus the winner's closeness. All numbers
   come from bundle.ranking; no AI.
2. A "Not picked for your business type" list from bundle.notSelected, each with a reason
   and a note that it can still be added.
3. Above the total: "Typical monthly spend for <segment> businesses: ₹X (from our
   5,000-lead audit)", where X is segmentTable.avgMonthlyBundleInr. Mapping:
   micro→"Micro retail & services", prof→"Professional offices",
   multi→"Small multi-site businesses", mfg→"Small manufacturers". en-IN format.
4. All new strings in en/hi/pa, appended to docs/I18N_REVIEW.md.
5. A Testing Library test rendering the receipt with a fixture bundle, asserting the
   "Why this one?" content and the spend line.
6. No horizontal scroll at 360 px.
7. Update plan/2_SOLUTION_BUILT_AND_VALIDATED.md.

DoD: CHECKS + (after build) npx.cmd playwright test --project="Mobile 360x800"
```
**You then:** look at S3 on a phone-sized window, in Hindi as well.

**End of Day 1:** run `npm.cmd run dev`, open your laptop's IP address on your phone (same Wi-Fi), do one full journey, and note anything ugly for tomorrow.

---

### T4 — Rule registry + security boundary (Day 2, about 3 h) — PLAN FIRST

**Switch to Plan mode, then paste:**
```
Task: T4 — Rule registry, RuleOutcome, import boundary, decision trace. PLAN FIRST.
Read plan/1_PROBLEM_AND_SOLUTION.md §6, src/domain/*.ts, eslint.config.mjs,
src/server/routeHandler.ts, src/server/logSafe.ts, src/app/trust/page.tsx,
tests/domain/eligibility.test.ts. Plan, then wait for go.

1. NEW src/domain/rules.ts → RULE_REGISTRY: { id, version:"1.0.0", title, checks, basis,
   kind:"eligibility"|"kyc" } for R_TIER, R_EMP, R_SITES, R_GSTIN, R_DEP, R_TERM, plus
   the check IDs kyc.ts already emits (don't change KYC logic). "basis" comes from §6,
   marked illustrative.
2. Refactor evaluate() so each rule is a registry function and evaluate() iterates the
   registry. Output must be identical: existing eligibility tests pass UNMODIFIED.
3. Additively add ruleVersion and decision ("eligible"|"excluded"|"needs_review") to
   EligibilityReason; keep `passed`. Tests: emitted IDs ⊆ registry and every eligibility
   entry is emitted; eligible + excluded case per rule (decision + ruleId); one
   needs_review case from KYC.
4. ESLint for src/domain/**: no-restricted-imports @google/genai, @upstash/*, stripe,
   @modelcontextprotocol/*, next, next/*, react, react-dom, server-only, @/server/*,
   ../server paths, node:*, fs; no-restricted-syntax banning `process` member access.
   If an existing domain file violates it (check voice.ts, flow.ts), move the file out
   and say so; never weaken the rule. Test tests/security/boundary.test.ts using the
   ESLint Node API lintText with filePath src/domain/__probe.ts: an error for a genai
   import and for process.env, none for a clean file.
5. .github/CODEOWNERS: "/src/domain/ @<owner>" (owner from git remote get-url origin;
   else leave a TODO and tell me).
6. traceId = crypto.randomUUID() in validateRequest(), returned. /api/advisor,
   /api/quote and /api/kyc/evaluate call a new logSafe.decision({traceId, route,
   outcomes:[{ruleId, ruleVersion, productId, decision}]}) — codes only, no reason text,
   no profile values. Add an x-trace-id response header; show the first 8 chars as
   "Decision trace" on the S3 receipt. Test: the log line has no GSTIN-like string.
7. /trust: a table rendered FROM RULE_REGISTRY ("Generated from the running rule
   registry") + a compact STRIDE table of the controls actually built (unbuilt =
   "Roadmap"). i18n en/hi/pa + I18N_REVIEW.md.
8. Update plan/2_SOLUTION_BUILT_AND_VALIDATED.md sections 4–5.

DoD: CHECKS + npm.cmd test -- eligibility boundary rules
```
**You then:** confirm the plan says the existing eligibility tests stay **unmodified**, then `go`. After green, open `/trust` and look at the rule table.

---

### T5 — Deploy + production test (Day 2, about 1 h)

**You first:** merge T4, `git push`, wait for Vercel to show **Ready**, and copy the production URL.

**Paste after the master prompt:**
```
Task: T5 — Deploy checkpoint. Production URL: <PASTE URL>
1. If the Vercel MCP is connected, confirm the latest deployment is READY and list build
   warnings; otherwise say it's not connected and skip.
2. $env:BASE_URL="<url>"; npx.cmd playwright test --project="Mobile-390x844"
3. Fetch <url>/api/health and report (no secrets).
4. Record the URL, date and pass counts in plan/2_SOLUTION_BUILT_AND_VALIDATED.md
   section 1 under "Production". No code changes unless a production-only failure
   needs one; if so, fix it and re-run.
DoD: production mobile E2E passes; health is ok.
```
**You then:** open the URL on your real phone and do one journey in Hindi.

---

### T6 — GST-free `/browse` (Day 2, about 2 h)

**Paste after the master prompt:**
```
Task: T6 — GST-free quick browse.
Read src/domain/rules.ts, src/app/page.tsx, src/app/journey/page.tsx, Step2Advisor.tsx,
Step3Quote.tsx.
1. /browse as a SERVER component: read the catalogue via src/server/data, filter with
   the R_GSTIN rule from RULE_REGISTRY using hasGstin:false only, and show the eligible
   products. No product-ID list anywhere, no new API route.
2. Toggle with computed text "Show all {total} · {n} need a GSTIN" reveals the rest,
   each tagged with R_GSTIN's own reason text.
3. "Browse without the form" link on the landing page.
4. Picking a product carries it into the journey: S1 still runs (GSTIN optional), S2
   shows "You picked <name>", S3 quotes with needs.productIds including it. Use the
   journey's existing sessionStorage state.
5. Tests: the split equals R_GSTIN computed over the catalogue (assert computed values,
   not literals); the toggle reveals exactly the rest; one mobile E2E: browse → pick →
   S3 shows the product.
6. i18n en/hi/pa + I18N_REVIEW.md; update plan/2_SOLUTION_BUILT_AND_VALIDATED.md (F29).
DoD: CHECKS + (after build) npx.cmd playwright test --project="Mobile-390x844" -g browse
```

---

### T7 — Live console feed (Day 2, about 2 h) — PLAN FIRST

**Switch to Plan mode, then paste:**
```
Task: T7 — Live demand signal: popularity + live /console feed. PLAN FIRST.
Read src/server/ratelimit.ts, src/app/api/order/route.ts, src/app/console/page.tsx,
src/domain/ranking.ts.
1. NEW src/server/demandSignal.ts (server-only):
   DemandEvent Zod .strict(): { segment: micro|prof|multi|mfg, productIds: string[]
   matching ^P\d\d$, ts: ISO }. Nothing else, ever.
   recordOrder(e): Upstash → ZINCRBY sathi:pop:<segment> 1 <id> per product; LPUSH
   sathi:feed json; LTRIM 0 49; EXPIRE 7 days. No Upstash env → in-memory equivalent.
   Errors are swallowed and logged via logSafe; an order never fails because of this.
   getPopularity(segment) → Record<id, number> ({} on error). getFeed(20).
2. Emit from /api/order after a successful order only. No new client write endpoint.
3. /api/advisor and /api/quote pass getPopularity(segment) into buildBundle.
4. GET /api/console/feed: new rate-limit category "feed" (30/min), no-store.
5. /console: a "Live now" panel at the top; poll every 5 s; pause when the tab is
   hidden; highlight new rows; label "Orders from this demo deployment — synthetic data".
   On error: a quiet "Live feed paused", keep the synthetic queue, no error screen.
6. SECURITY TEST tests/security/demandSignal.test.ts: extra keys (gstin, tradeName,
   legalName, phone, email, signatoryId, pan, city, ip) are REJECTED; a stored event has
   exactly the allowlisted keys and matches no GSTIN regex.
7. Tests: popularity round trip; ranking changes with popularity; feed shape; rate limit.
8. A "What the live feed contains" note on /trust; i18n; update the status file (note:
   production needs the Upstash env vars).
DoD: CHECKS + npm.cmd test -- demandSignal console
```
**You then:** open two windows, finish an order in one, and watch it appear on `/console` in the other. Merge, push, and check it on production too.

---

## 5. Day 2, 18:00 — decision point

Answer honestly:
- **Is everything merged so far working on production, on your phone?**
  - **No** → skip straight to T11, then fix only what's broken.
  - **Yes, and it's before 18:30** → do **T8** (idempotency, 1 h). Do **T9** (judge MCP) only if you'll actually demo it from your laptop.
  - **Yes, but it's late** → T11.

### T8 — Idempotency (optional, 1 h)
```
Task: T8 — Idempotency-Key on /api/order.
1. Accept an Idempotency-Key header (UUID v4, Zod; 400 if malformed). Store
   sha256(key) → order response for 2 h (Upstash, else in-memory). A repeat returns the
   stored response with Idempotent-Replay: true and does NOT emit a second demand event.
2. Client: crypto.randomUUID() once per order attempt, kept in sessionStorage, reused
   on retry, cleared after success.
3. Tests: same key → same orderId + one demand event; different keys → different
   orders; malformed → 400.
4. Update plan/2_SOLUTION_BUILT_AND_VALIDATED.md.
DoD: CHECKS + npm.cmd test -- order
```

### T9 — Judge MCP server (optional, 1.5 h)
```
Task: T9 — Judge-facing MCP server, local, read-only. Ask me before installing
@modelcontextprotocol/sdk (dev dependency). Check its current docs for the stdio API.
1. mcp/judge-server.ts (run: npx.cmd tsx mcp/judge-server.ts). Tools: list_rules,
   explain_rule(id), build_quote(profile, categories) incl. ranking breakdown (reject any
   GSTIN/phone/PAN-like string), leak_data (funnel + avoidableLeaks from
   aggregates.json), project_status (section 1 of plan/2_...md).
2. Tool logic as exported plain functions with unit tests; a test that src/domain
   cannot import mcp/.
3. plan/MCP_SETUP.md with the Windows Claude Desktop config:
   {"mcpServers":{"accel-sathi-judge":{"command":"cmd","args":["/c","npx","tsx",
   "C:\\dev\\accel-sathi\\mcp\\judge-server.ts"]}}}
4. Keep mcp/ out of the Next build. Update the status file.
DoD: CHECKS + npm.cmd test -- judge
```

---

### T11 — Final verification + docs (Day 2, about 1 h) — ALWAYS DO THIS

```
Task: T11 — Final verification + docs sync. Production URL: <PASTE URL>
1. CHECKS + E2E on Mobile-390x844, Mobile 360x800, Desktop-1280x800 locally, and
   Mobile-390x844 against production ($env:BASE_URL).
2. Rewrite plan/2_SOLUTION_BUILT_AND_VALIDATED.md so every line is VALIDATED, BUILT
   (unverified) or SIMULATED, exactly matching what the commands just showed. Remove
   claims for anything not built.
3. docs/DEMO_SCRIPT.md: beats for what was actually built (micro vs clinic contrast,
   "Why this one?", /trust registry, live /console, /browse if built). Use ONLY prices
   the site computes now — run the code to get them.
4. docs/JUDGE_QA.md: Q&A on TOPSIS (weights, why these criteria), the rule registry +
   lint boundary, what the live feed stores, and why no database. Follow the wording
   rules in plan/1_PROBLEM_AND_SOLUTION.md §9.
5. Give me a list of anything I must still do by hand.
DoD: all green; I've read the updated status file.
```
**Then:** merge, push, confirm production is Ready. **CODE FREEZE.** No more feature changes.

---

## 6. After every task — your review routine (5–10 min)

1. Read Claude's report. **Every DoD line must say pass.** If a test expectation changed, does the reason make sense?
2. In PowerShell:
   ```powershell
   git diff main...HEAD --stat
   npm.cmd run dev
   ```
3. Click through the feature on a phone-sized window (browser dev tools, 390 px wide).
4. Merge:
   ```powershell
   git switch main
   git merge --ff-only task/<branch-name>
   git push
   ```
5. **Start a new session** for the next task.

---

## 7. When something goes wrong — paste these

**A check failed and you want Claude to fix it (same session):**
```
The DoD failed. Diagnose the root cause before changing anything; tell me the cause in
2–3 sentences, then fix it. Don't skip, delete or weaken any test or lint rule. Re-run
the full DoD and report.
```

**The session ran out of context or you closed it mid-task (new session):**
```
[master prompt], then:
Resume task <ID> on the existing branch task/<ID>-... . Do NOT create a new branch.
Run git log main..HEAD and git status, compare against the task's Prompt and "Resume"
line in plan/BUILD_PLAN.md, tell me what's done vs left, then finish only what's left
and run the full DoD.
```

**Claude wants to do more than the task:**
```
Stop. Only the current task. Put the other idea under a "Later" heading in your final
report instead.
```

**You aren't sure the work is real:**
```
Prove it: run the DoD commands again now and paste the summary line of each. Then show
me the one test that most directly proves this task works, and explain what it asserts.
```

**Production is broken and you're short on time:**
```
Production at <url> shows <symptom>. Don't add features. Find the smallest change that
fixes it, or tell me which merge commit to revert (git revert, never reset). Run CHECKS
before committing.
```

---

## 8. Demo preparation (Day 2 evening + Day 3)

**Prompt for a rehearsal check (new session, after the freeze, no code changes):**
```
Read docs/DEMO_SCRIPT.md, docs/JUDGE_QA.md and plan/2_SOLUTION_BUILT_AND_VALIDATED.md.
Do NOT change code. Act as a skeptical hackathon judge focused on security and
dynamicity. Ask me the 10 hardest questions about this build, one at a time; after each
of my answers, tell me if any claim I made goes beyond what the status file says is
VALIDATED.
```

**The 90-second story:**
1. **Kirana owner, Hindi, no GSTIN** → S3: one broadband (AirFiber, 2-day install) + one line. "Why this one?" shows the comparison, and the price sits near typical spend for that segment.
2. **Same journey as a clinic** → a different bundle. "The rules didn't change; the fit did."
3. **/trust** → the rule table is generated from the running code; the build fails if AI code touches the rules.
4. **/console** → the order you just placed appears live, with segment and products only, no identity.
5. **/browse** → the products that need no GSTIN, worked out by the same rule.

**Your own to-do list:**
- [ ] Hindi and Punjabi strings checked by a fluent speaker (`docs/I18N_REVIEW.md`).
- [ ] Deck prices updated to what the live site shows now (they changed in T2).
- [ ] At least 2 full rehearsals, mostly in template mode (to save Gemini quota). Trigger the AI fallback once on purpose.
- [ ] Phone charged and on mobile data as a backup to venue Wi-Fi.
- [ ] Open the production URL 5 minutes before your slot.
- [ ] Ready line: "That legal mapping is illustrative of general norms, not a legal opinion."
- [ ] Final check: every ticked box matches what production actually does.
