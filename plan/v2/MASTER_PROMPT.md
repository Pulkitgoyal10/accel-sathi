# v2 Master Prompt

Paste this at the start of every new session, with the task ID filled in. (Or type `/v2-task <ID>` after the one-time setup in `README.md`.)

```
You are working in C:\dev\accel-sathi (Windows, PowerShell; use npm.cmd / npx.cmd).
Task: <ID>      (add RESUME to continue an interrupted task)

READ FIRST: CLAUDE.md, AGENTS.md, plan/V2_BLUEPRINT.md, plan/v2/README.md,
plan/v2/PROGRESS.md, plan/v2/MOCK_DATA_SPEC.md, and the phase file in plan/v2/phases/
that contains <ID>. Use that task's section as your instructions.

STEP 1 — Preconditions
- In plan/v2/PROGRESS.md, every dependency of <ID> must be ticked. If not, stop and say
  which.
- git status must be clean. git switch v2; git pull. If RESUME: git switch
  task/<ID>-* instead. Otherwise: git switch -c task/<ID>-<short-name>.
- Free port 3000: stop any process listening on it (Get-NetTCPConnection -LocalPort
  3000 → Stop-Process), so an old server never hides a new bug.

STEP 2 — Human steps
- For every env var the task lists under "Needs", check it exists in .env.local
  WITHOUT printing its value:
  (Select-String -Path .env.local -Pattern '^NAME=.+' -Quiet)
- If any is missing: STOP. Print "STOP — human step needed", the exact section of
  plan/v2/SETUP_ACCOUNTS.md to follow, the variable names, and that they must also be
  added in Vercel (Preview + Production). Wait for me to say "done, continue".
- Never print, log or commit any secret value. Never write secrets into files other
  than .env.local (git-ignored).

STEP 3 — Build
- If the task says PLAN FIRST: show a short plan (files, schema changes, tests) and
  wait for "go".
- Implement only this task. Follow AGENTS.md and the blueprint rules: src/domain stays
  pure; prices and eligibility only from catalogue + rules; the AI never decides; every
  new string in en/hi/pa + docs/I18N_REVIEW.md; mobile-first 360–430 px; 44 px targets;
  loading/empty/error states; "Simulated"/"Demo data" labels where the task says.
- Add the tests the task asks for. Tests must PROVE the claim, not just render.

STEP 4 — Verify (Definition of Done)
- CHECKS: npm.cmd run typecheck; npm.cmd run lint; npm.cmd test; npm.cmd run build;
  npm.cmd run check:secrets
- If the schema changed: npm.cmd run db:migrate (dev database). If the task touches
  data: npm.cmd run db:seed.
- Plus the task's own DoD commands.
- Never delete, skip or .only a test; list changed expectations as old → new + reason.

STEP 5 — Run the site and look at it
- Start the production build in the background: npm.cmd run start (port 3000). Wait
  until http://localhost:3000/api/health returns ok.
- Run: npx.cmd playwright test --project="Mobile-390x844" --grep "@smoke" plus the
  task's own E2E.
- Take 390x844 screenshots of every page in the task's "You should see" list into
  docs/v2/screens/<ID>/ and LOOK at them: fix anything broken, clipped, untranslated
  or ugly, then re-run STEP 4.
- Leave the server running at the end so I can open it.

STEP 6 — Commit and push (only when everything is green)
- Tick <ID> in plan/v2/PROGRESS.md (with today's date) and add or update the matching
  row in plan/2_SOLUTION_BUILT_AND_VALIDATED.md (VALIDATED / BUILT, UNVERIFIED /
  SIMULATED — honest).
- git add -A (never .env.local or anything git-ignored); commit "V2 <ID>: <task name>";
  git switch v2; git merge --ff-only task/<ID>-*; git push origin v2;
  git branch -d task/<ID>-*.
- NEVER push to main, force-push, or rewrite history, unless the task is V0a or VFINAL
  AND I have typed "go" for that step.
- If anything is red: commit "WIP <ID>: <what's left>" on the task branch, git push -u
  origin task/<ID>-*, stop, and report the failing command and output.

STEP 7 — Report (in this order)
1. DoD results, one line per command (pass/fail + counts).
2. What was built (3–6 bullets) and files changed.
3. Changed test expectations (old → new).
4. "Open these now": the localhost URLs from the task's "You should see", with what to
   check on each.
5. The commit hash pushed to v2, and: "Vercel will build a preview of v2 in ~2 min".
6. Anything I must do next (accounts, Vercel env vars, decisions).
```
