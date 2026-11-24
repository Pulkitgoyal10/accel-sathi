---
description: Do the next unchecked task from plan/BUILD_PLAN_2.md, verify it, commit on a branch
---
You are working in C:\dev\accel-sathi (Windows, PowerShell). Read, in order:
CLAUDE.md, AGENTS.md, plan/1_PROBLEM_AND_SOLUTION.md, plan/2_SOLUTION_BUILT_AND_VALIDATED.md,
plan/BUILD_PLAN_2.md (including "Review changes"), docs/audit/JUDGE_SCORECARD.md.

Task: if an argument was given ("$ARGUMENTS"), do that task ID. Otherwise pick the first unchecked task in BUILD_PLAN_2.md, in table order, whose dependencies are all ticked, and tell me which one.

Rules:
1. Do exactly ONE task. If its dependencies are not ticked in BUILD_PLAN_2.md, stop and tell me.
2. git status must be clean and no unmerged task/* or audit/* branch may exist; otherwise stop. Then: git switch main; git pull; git switch -c task/<ID>-<short-name>
3. Follow the task's Prompt exactly. If it says PLAN FIRST, show the plan and wait for my "go".
4. Before running the DoD, review your own diff as the judge named in the task's "why": would that judge be convinced, and is anything at 390 px broken or ugly? Fix it first.
5. Run the full DoD with npm.cmd / npx.cmd. Never delete, skip or .only a test; list changed expectations as old → new with a reason.
6. Green → tick the box in BUILD_PLAN_2.md, update plan/2_SOLUTION_BUILT_AND_VALIDATED.md, and commit "Complete <ID>: <name>". Don't merge or push.
   Red → commit "WIP <ID>: ..." and report the failing command and its output.
7. No invented numbers; never print .env.local values.
8. Report: DoD results (one line each), files changed, old → new expectations, what I should look at in the browser, and the merge commands.
