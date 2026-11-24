# Round 2 — Think like a judge, then build to win

You have T1–T11 done. Round 2 has three phases:

1. **Audit:** Claude Code acts as a panel of judges. It inspects the real build (code, tests, the running app, screenshots), scores it, attacks it, and finds what would lose points.
2. **Plan:** it turns that into `plan/BUILD_PLAN_2.md`, with tasks R1, R2, … in the same format as before (prompt + Definition of Done per task).
3. **Build:** you run those tasks exactly like T1–T11: one session per task, then review and merge.

Then a fresh session attacks the plan before you build anything, so the plan isn't grading itself.

---

## Step 0 — Before you start (PowerShell)

```powershell
cd C:\dev\accel-sathi
git switch main
git pull
git branch
```
If `task/T11-final-verification` (or any `task/*` branch) isn't merged yet, merge it now:
```powershell
git merge --ff-only task/T11-final-verification
git push
```

---

## Step 1 — The Judge Audit (new session, **Plan mode**, about 45–90 min)

Open a new session in the Code tab on `C:\dev\accel-sathi`, switch to **Plan mode**, and paste this:

```
You are now a panel of five expert judges for the Airtel SYNC / YTL Hackathon 2026,
Track A "Project Udyam Digital". This jury said its two priorities are SECURITY first and
DYNAMICITY second. Your job: find every reason this build could lose, and every
high-leverage way it could win. Be harsh, specific and evidence-based. Do NOT change any
application code in this session. You may only create files under plan/ and docs/audit/.

THE PANEL (score separately, then reconcile):
 1. Security & compliance judge — DPDP data minimisation, DoT/TRAI KYC norms, OWASP
    API Top 10, AI safety (prompt injection, AI never deciding money/eligibility/KYC).
 2. Product/UX judge — a Hindi-first kirana owner on a cheap Android phone on a weak
    connection; first 30 seconds, clarity, trust, accessibility.
 3. Engineering judge — architecture, test quality (do tests prove the claims or just
    run?), determinism, failure modes, maintainability, stack choices.
 4. Business judge (Airtel Accel Business) — does this credibly move 7.4% conversion and
    the 32% avoidable drop-outs; does it fit how Airtel actually sells; is the impact
    model honest?
 5. Demo judge — what will visibly impress in a 5–7 minute slot plus Q&A, and what will
    embarrass the team live?

PHASE A — EVIDENCE (do this first; cite file paths, test names and command output)
 a. Read: CLAUDE.md, AGENTS.md, plan/1_PROBLEM_AND_SOLUTION.md,
    plan/2_SOLUTION_BUILT_AND_VALIDATED.md, plan/BUILD_PLAN.md, docs/DEMO_SCRIPT.md,
    docs/JUDGE_QA.md, docs/SECURITY.md, docs/ARCHITECTURE.md, README.md.
 b. Map the code: src/domain, src/server, src/app (all pages + api), components/journey,
    e2e, tests, mcp/.
 c. Run: npm.cmd run typecheck; npm.cmd run lint; npm.cmd test; npm.cmd run build.
 d. Walk the real app: npm.cmd run build, then start it (node ./node_modules/next/dist/bin/next start)
    and write a throwaway Playwright script under docs/audit/ that, at 390x844, takes
    screenshots of every page and every journey step for (1) a Hindi kirana with no GSTIN
    and (2) an English clinic with an active GSTIN, and records the time and number of
    taps from landing to quote. Save the screenshots in docs/audit/screens/. LOOK at them
    and judge them visually: hierarchy, clutter, wording, trust signals, Hindi rendering,
    tap targets.
 e. Red-team (read code + small local requests only; never against production):
    - prompt injection through the advisor free text (can it change a price, eligibility,
      a product, or leak the system prompt?)
    - rate-limit evasion: does getClientIp trust a client-supplied x-forwarded-for?
      What does Vercel actually guarantee? (check current Vercel docs)
    - token tampering/replay, expired tokens, consent bypass, order without KYC
    - registry enumeration and timing differences between valid/invalid/unknown IDs
    - idempotency key reused with a different body
    - PII in logs, responses, the live feed, error pages, the MCP tools
    - CSP and security headers on real responses
    - anything in the client bundle that shouldn't be there
 f. Check the claims: every claim in DEMO_SCRIPT.md and JUDGE_QA.md must trace to code
    or a test. List any claim that is overstated.

PHASE B — SCORECARD
 Write docs/audit/JUDGE_SCORECARD.md:
 - Each judge scores 1–10 on: Innovation, Technical execution, Security, Dynamicity,
   UX, Business impact, Feasibility/scale, Presentation. One-line evidence for each
   score.
 - "Top 10 ways we lose" — concrete, ranked by likelihood x damage, each with evidence.
 - "Top 5 questions a judge will ask that we currently answer weakly".
 - Red-team findings: severity (critical/high/medium/low), reproduction, fix idea.
 - Known issues from the status file section 6: still true or not?

PHASE C — IDEAS (wide first, then ruthless)
 Generate at least 25 improvement ideas across four lanes: UI/UX, Functionality,
 Tech stack/engineering, Connectors/integrations (including Claude/MCP connectors,
 Vercel, GitHub, Upstash, and anything free-tier). Also evaluate these hypotheses —
 accept or reject each with evidence, don't just agree:
  H1  "Verifiable decision receipt": sign the quote + rule outcomes with the existing
      jose secret, put a QR on the S3 receipt (qrcode is already installed), and add a
      /verify page that re-runs the same pure rules and shows "genuine, recomputed,
      matches" — security made visible.
  H2  "What-if" panel on S3: toggle GSTIN / employees / sites / segment and watch the
      bundle and the rule outcomes change live, with the changed rule highlighted —
      dynamicity made visible.
  H3  Journey stopwatch: measure time-to-quote in-app and compare it with the
      multi-day baseline, clearly labelled as measured for this session only.
  H4  Offline-tolerant PWA: a service worker caches the app shell + catalogue and queues
      failed POSTs (rural networks are the case's reality).
  H5  Cross-device resume code derived from the signed token, without storing PII.
  H6  More AI touchpoints that never decide: an S4 fix-it sentence on a KYC mismatch, S5
      milestone narration, a PII-free handoff brief for the human agent on /console.
  H7  Marathi (10.1% of leads per aggregates.json languageMix) as a fourth language —
      only if it can be human-reviewed in time.
  H8  Tamper-evident decision log (a hash chain of trace IDs + rule codes, no PII),
      currently "Roadmap" on /trust.
  H9  Fix the clinic's double-broadband case (failover requires a fibre base) — is the
      current behaviour right, and how should the receipt explain it?
  H10 Bind the idempotency key to a body hash (409 on mismatch).
  H11 Remove unused dependencies (framer-motion, unused @radix-ui/*) and show a smaller
      bundle / better Lighthouse mobile score.
  H12 Agent/ops side: a /console view where a reviewer opens a NEEDS_REVIEW KYC case and
      sees the exact ruleId and the AI-drafted brief, and can resolve it.
  H13 Production E2E reliability: a safe way to run the production suite without
      weakening the real rate limit.
  H14 Connectors: GitHub branch protection so CODEOWNERS is actually enforced; the
      Vercel MCP for deploy checks; the judge MCP actually tried in Claude Desktop.

 Score EVERY idea in a table in docs/audit/IDEAS.md:
  judge impact (1–5) | demo visibility (1–5) | security/dynamicity fit (1–5) |
  risk of breaking the demo (1–5, high = risky) | hours | verdict (BUILD / LATER / NO).
 Hard constraints — an idea that breaks one is NO:
  - AGENTS.md rules (no stored PII, no accounts, no third-party scripts, no
    NEXT_PUBLIC_ secrets, mobile-first, Simulated tags, no invented numbers);
  - free tier only; no new paid service; no database of people;
  - must be demonstrable in under 60 seconds or answer a likely judge question;
  - must not destabilise the journey that already works.

PHASE D — THE PLAN
 Write plan/BUILD_PLAN_2.md in EXACTLY the same format as plan/BUILD_PLAN.md: the same
 "Rules for the agent" (copy them), the same CHECKS block, a queue table
 (ID R1, R2, ... | Task | Tier MUST/SHOULD/COULD | Depends on | Est. | Status [ ]), and
 for each task: why (which judge/finding it answers), a self-contained Prompt block, a
 Definition of Done with exact PowerShell commands and at least one test that PROVES
 the claim (not just "renders"), and a Resume line. Mark risky tasks PLAN FIRST.
 Order: critical/high red-team fixes first, then the highest score-per-hour wins, and
 the last task is always "R-final: re-verify everything + update status, demo script
 and JUDGE_QA". Keep the total realistic for the time I have: <HOURS LEFT> hours of
 build time, leaving at least 6 hours for rehearsal. Put a "Cut line" under the table.

PHASE E — THE WINNING STORY
 Write docs/audit/WINNING_NARRATIVE.md: the one-sentence pitch; the 5-minute demo flow
 AFTER Round 2 (beat by beat, what's on screen, what's said, which judge it scores
 with); the 3 "wow" moments; and the top 10 Q&A answers, each grounded in a file or
 test. Follow the wording rules in plan/1_PROBLEM_AND_SOLUTION.md §9.

FINISH: commit the new files on branch audit/round2 with the message
"Round 2 judge audit and plan". Then reply with: the overall score per judge, the top 5
ways we lose, the R-task table, and anything you need me to decide.
```

Before you paste it, **replace `<HOURS LEFT>`** with your real number of build hours, for example `20`.

**You then:**
- Read the reply and open `docs/audit/screens/` to look at the screenshots yourself.
- Plan mode will show its plan first. Approve it so it can run the commands and write files.

---

## Step 2 — Second opinion: attack the plan (new session, about 20 min)

A separate session that didn't write the plan reviews it, so the plan isn't grading itself.

```
You did NOT write the files in docs/audit/ or plan/BUILD_PLAN_2.md. Read them, plus
AGENTS.md, plan/1_PROBLEM_AND_SOLUTION.md and plan/2_SOLUTION_BUILT_AND_VALIDATED.md, and
check them against the actual code. Act as the toughest judge in the room and as a
senior engineer who has to ship this in <HOURS LEFT> hours. Don't change application code.

1. Which R-tasks are not worth their hours, or risk breaking a working demo? Say cut,
   shrink or reorder, and why.
2. What high-value improvement is missing?
3. Are any scorecard claims or red-team findings wrong when you check the code? Verify
   each critical/high finding yourself.
4. Is every task's Definition of Done strong enough to prove the claim? Strengthen weak
   ones.
5. Does any task break an AGENTS.md rule?
Then edit plan/BUILD_PLAN_2.md directly with your changes, add a "Review changes" section
at the bottom listing each one with its reason, and commit on the same audit/round2
branch.
```

**You then:** read the "Review changes" section and decide. Then merge the audit branch:
```powershell
git switch main
git merge --ff-only audit/round2
git push
```

---

## Step 3 — Point the agent at the new plan (once)

Paste this in a new session:
```
Update CLAUDE.md and .claude/commands/next-task.md (and plan/next-task.md) so they use
plan/BUILD_PLAN_2.md as the active task queue instead of plan/BUILD_PLAN.md. Keep
BUILD_PLAN.md as completed history. Commit on main with "Switch to BUILD_PLAN_2" and push.
```
(If it can't write to `.claude`, copy the file yourself with `Copy-Item plan\next-task.md .claude\commands\next-task.md -Force`.)

---

## Step 4 — Build loop for R-tasks (same as T1–T11)

For every R-task: new session, then paste this master prompt with the task ID filled in:

```
You are working in C:\dev\accel-sathi (Windows, PowerShell). Read, in order:
CLAUDE.md, AGENTS.md, plan/1_PROBLEM_AND_SOLUTION.md,
plan/2_SOLUTION_BUILT_AND_VALIDATED.md, plan/BUILD_PLAN_2.md, docs/audit/JUDGE_SCORECARD.md.

Task: <R-ID>

Rules:
1. Do exactly this ONE task. Check its dependencies are ticked in BUILD_PLAN_2.md;
   if not, stop and tell me.
2. git status must be clean and no unmerged task/* branch may exist, else stop. Then:
   git switch main; git pull; git switch -c task/<R-ID>-<short-name>
3. Follow the task's Prompt exactly. PLAN FIRST → show the plan, wait for "go".
4. Before you finish, review your own diff as the judge named in the task's "why":
   would that judge be convinced, and is anything visible on screen at 390 px broken
   or ugly? Fix it before running the DoD.
5. Run the full DoD with npm.cmd / npx.cmd. Never delete, skip or .only a test;
   changed expectations are listed old → new with a reason.
6. Green → tick the box in BUILD_PLAN_2.md, update
   plan/2_SOLUTION_BUILT_AND_VALIDATED.md, and commit "Complete <R-ID>: <name>". Don't
   merge or push. Red → commit "WIP <R-ID>: ..." and report the failing command and
   output.
7. No invented numbers; never print .env.local values.
8. Report: DoD results (one line each), files changed, old → new expectations, what I
   should look at in the browser, and the merge commands.
```

After each task: look at it in the browser, then merge, either by telling Claude *"I've reviewed it. Merge this branch into main and push."* or by running the merge commands yourself. Start a new session for the next task.

The recovery prompts in `PLAYBOOK_2_DAYS.md` section 7 (fix it / resume / stay in scope / prove it / production broken) still apply.

---

## Step 5 — Halfway check (after about half the R-tasks)

```
Re-read docs/audit/JUDGE_SCORECARD.md and plan/BUILD_PLAN_2.md. Re-score the build as the
same five judges based on what is merged on main NOW (run the checks; take fresh 390 px
screenshots of anything that changed). What moved, what didn't, and do the remaining
R-tasks still beat rehearsing? Recommend continue, reorder or stop. Don't change code.
```

---

## Step 6 — Final dress rehearsal with a hostile judge (after the last R-task)

```
Read docs/audit/WINNING_NARRATIVE.md, docs/DEMO_SCRIPT.md, docs/JUDGE_QA.md and
plan/2_SOLUTION_BUILT_AND_VALIDATED.md. Don't change code. You are the toughest
security-and-dynamicity judge on the panel. Ask me 12 hard questions one at a time,
mixing security, AI safety, business impact and "show me live". After each answer, score
it 1–5, tell me if I claimed anything beyond what the status file says is VALIDATED, and
give me a tighter 2-sentence answer.
```

---

## Rules that still hold
- One task per session; you review and merge; no merge on red.
- Code freeze at least 6 hours before you present. Rehearse after that, no features.
- Only quote prices and numbers the live site or `aggregates.json` shows.
- Before presenting: open every checked box and confirm production actually does it.
