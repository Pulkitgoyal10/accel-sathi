# CLAUDE.md — Accel Sathi

@AGENTS.md

## Where the plan lives
- `plan/BUILD_PLAN_2.md` — the ACTIVE task queue (Round 2: R1, R2a, R3, R2b, R5, R4, R-final). One task per session; `/next-task` runs the loop. Read its "Review changes" section too.
- `plan/BUILD_PLAN.md` — Round 1 (T1–T11), completed history only.
- `docs/audit/` — the Round 2 judge scorecard, ideas and winning narrative.
- `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` — status of record. Update it only as a task says.
- `plan/1_PROBLEM_AND_SOLUTION.md` — the case, numbers, legal basis, wording rules (§9).

## Working rules
- Windows host, PowerShell. Use `npm.cmd` / `npx.cmd`; set env vars as `$env:NAME="value"`.
- Checks: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`, `npm.cmd run check:secrets` (after build).
- E2E needs a build first: `npx.cmd playwright test --project="Mobile-390x844"`.
- Work on `task/<ID>-<name>` branches. Never merge to `main` and never force-push; the human merges.
- Never read, print or commit `.env.local` values, `data/raw/`, `source/` or lead CSVs.
- `src/domain/` is the decision layer: pure TypeScript, no I/O, no AI, no `process.env`, no server or framework imports.
- Never invent numbers. Prices come from the running code; business figures come from `src/data/aggregates.json`.
