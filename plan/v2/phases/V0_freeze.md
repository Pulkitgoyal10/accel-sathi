# Phase V0 — Freeze the safe demo, open the v2 branch

**Why:** judges must always have a working site. Round 2 is finished on branches but not on `main`. We lock it in as `v1-demo-stable`, then do all v2 work on `v2`.

---

## V0a — Merge Round 2 → main, deploy, tag, create v2

**You first:** close any running dev servers. Have the Vercel dashboard open.

**Task instructions (Claude Code):**
```
This task is special: it may push to main, but only after I type "go".
1. List all unmerged task/*, audit/*, mentor/* branches with their last commit and
   which plan task they complete (BUILD_PLAN_2 R-tasks, R-final). Show the order you
   will merge them in (fast-forward where possible; if a branch needs a real merge,
   explain why). Wait for "go".
2. After "go": merge them into main in that order, run all CHECKS and the full local
   E2E (Mobile-390x844, Mobile 360x800, Desktop-1280x800). Only if green: git push
   origin main.
3. Wait for me to confirm the Vercel production deploy is "Ready", then run the
   production smoke: $env:BASE_URL="https://accel-sathi-pkwc.vercel.app";
   npx.cmd playwright test --project="Mobile-390x844" --grep "@prod";
   Remove-Item Env:BASE_URL
4. Tag: git tag -a v1-demo-stable -m "Round 2 demo-stable"; git push origin
   v1-demo-stable.
5. Create the v2 branch: git switch -c v2; git push -u origin v2.
6. Create docs/v2/screens/ and docs/v2/DEMO_PERSONAS.md (empty headings for now).
Commit "V2 V0a: freeze v1-demo-stable and open v2" on v2 and push.
```
**You should see:** production URL shows the Round 2 site (`/verify` and `/break-it` work); GitHub shows tag `v1-demo-stable` and branch `v2`; Vercel starts a preview for `v2`.

**If it fails:** nothing is pushed to main until all checks are green. Fix on the branch first.

---

## V0b — New principle, agent rules, Back-button fix — PLAN FIRST

**You first:** read the proposed AGENTS.md text when Claude shows it and approve it (decision D1 in the blueprint).

**Task instructions:**
```
1. Write the new AGENTS.md (show me the diff first, wait for "go"):
   - Principle "Explain, Decide, Forget" becomes "Explain, Decide, Remember only with
     consent": guest by default; account offered, never forced before checkout;
     minimal PII (phone/email encrypted at rest + hash for lookup; GSTIN masked + hash,
     never full); consent ledger; export + delete; documents never stored as images,
     extracted fields auto-expire in 30 days.
   - Keep every other rule (TypeScript strict, Zod everywhere, src/domain pure,
     prices/eligibility only from catalogue + rules, AI never decides, no third-party
     scripts in the browser, Simulated/Demo labels, mobile-first, en/hi/pa, no invented
     numbers).
   - Add: databases (Postgres = system of record, Mongo = documents/content, Redis =
     cache/limits), secrets only in .env.local/Vercel, demo data labelled
     source='seed'.
2. Update CLAUDE.md: active plan = plan/v2/ (PROGRESS.md + phase files +
   MASTER_PROMPT.md); BUILD_PLAN*.md are history; branch model main/v2/task.
3. Implement BUILD_PLAN_3 task E1 (phone Back button stays inside the journey and
   going back keeps answers) exactly as specified in plan/BUILD_PLAN_3.md, with its
   tests.
4. Update plan/1_PROBLEM_AND_SOLUTION.md §3 and docs/PRIVACY_NOTE.md to the new
   principle (wording rules §9 still apply).
Extra DoD: the E1 tests named in BUILD_PLAN_3 pass; E2E journey back-navigation test
on Mobile-390x844.
```
**You should see:** http://localhost:3000/journey: answer S1 → S2 → S3, press the browser Back button → you land on S2 with your answers intact (not the home page). `/trust` and the privacy note show the new principle text.
