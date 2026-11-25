# CLAUDE.md — Accel Sathi

@AGENTS.md

## Where the plan lives (v2 is ACTIVE)
- `plan/v2/` — the ACTIVE plan. Start every session with `plan/v2/MASTER_PROMPT.md` (or `/v2-task <ID>`). The tracker is `plan/v2/PROGRESS.md`; the tasks are in the phase files `plan/v2/phases/*.md`; the demo dataset is `plan/v2/MOCK_DATA_SPEC.md`; accounts and keys are in `plan/v2/SETUP_ACCOUNTS.md`.
- `plan/V2_BLUEPRINT.md` — the v2 architecture and the reasons behind it.
- `plan/BUILD_PLAN.md`, `BUILD_PLAN_2.md`, `BUILD_PLAN_3.md` — history (Rounds 1–3), not the active plan. v2 tasks may name a BUILD_PLAN_3 task (for example E1) as their spec; read that section, but track progress in `plan/v2/PROGRESS.md`.
- `docs/audit/` — the Round 2 judge scorecard and narrative.
- `plan/2_SOLUTION_BUILT_AND_VALIDATED.md` — status of record. Update it honestly after each task.
- `plan/1_PROBLEM_AND_SOLUTION.md` — the case, numbers, legal basis, wording rules (§9).

## Branches (model: main / v2 / task)
- `main` = production (frozen at tag `v1-demo-stable` until VFINAL). Push to `main` only in V0a / VFINAL, after the human types "go".
- `v2` = integration branch. Each task: `task/<ID>-<name>` from `v2` → green → fast-forward merge into `v2` → `git push origin v2`.
- `task/*` = one branch per task, short-lived, named after the task ID in `plan/v2/PROGRESS.md`.
- Never force-push or rewrite history.

## Working rules
- Windows host, PowerShell. Use `npm.cmd` / `npx.cmd`; set env vars as `$env:NAME="value"`.
- Checks: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`, `npm.cmd run check:secrets` (after build). With a DB: `npm.cmd run db:migrate`, `npm.cmd run db:seed`.
- E2E needs a build first: `npx.cmd playwright test --project="Mobile-390x844"`.
- Before starting a server, free port 3000. After a task, leave `npm.cmd run start` running for the human.
- Secrets: only in `.env.local` (git-ignored) and Vercel. Check that they exist without printing them. If a needed one is missing, STOP and point to `plan/v2/SETUP_ACCOUNTS.md`.
- Never read, print or commit `.env*` values, `data/raw/`, `source/` or lead CSVs.
- `src/domain/` is the decision layer: pure TypeScript, no I/O, no AI, no DB/auth clients, no `process.env`, no server or framework imports.
- Principle: Explain, Decide, Remember only with consent (see AGENTS.md). Guest by default; minimal encrypted PII; consent ledger; export + delete; no stored document images.
- Prices and eligibility only from the catalogue + rules; every order and payment recomputes them.
- Never invent numbers. Business figures come from `src/data/aggregates.json`; seeded data is labelled "Demo data"; simulations are labelled "Simulated"; estimates are labelled "estimate".
