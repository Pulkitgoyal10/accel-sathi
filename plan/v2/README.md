# Accel Sathi v2 — Execution Kit (start here)

This folder turns `plan/V2_BLUEPRINT.md` into step-by-step work for Claude Code. Every task has:
- **what we are building**
- **what you do first** (free accounts, keys)
- **the prompt**
- **what you should see** on the running site afterwards

Claude Code commits, runs the site, checks it, and pushes to GitHub after every task.

## Folder map

```
plan/
  V2_BLUEPRINT.md          ← the "why" and the architecture (read once)
  v2/
    README.md              ← this file: how to use the kit
    PROGRESS.md            ← the task tracker; Claude Code ticks boxes here
    MASTER_PROMPT.md       ← paste at the start of every session (+ task ID)
    v2-task.md             ← the same prompt as a slash command (/v2-task V1a)
    SETUP_ACCOUNTS.md      ← every free account: where, how, when, which env vars
    MOCK_DATA_SPEC.md      ← the big demo dataset: volumes, personas, distributions
    phases/
      V0_freeze.md         V1_data_platform.md    V2_products.md
      V3_accounts.md       V4_commerce.md         V5_notifications.md
      V6_ai_agent.md       V7_kyc_documents.md    V8_impact.md
      V9_3d_motion.md      V10_console_whatsapp_trust.md
      V11_scale.md         V12_security.md        VFINAL_release.md
docs/v2/screens/<TASK>/    ← screenshots Claude Code takes after each task
```

## One-time setup (10 minutes)

In PowerShell:
```powershell
cd C:\dev\accel-sathi
New-Item -ItemType Directory -Force .claude\commands
Copy-Item plan\v2\v2-task.md .claude\commands\v2-task.md -Force
git add plan .claude CLAUDE.md
git commit -m "Add v2 execution kit"
git push
```
Then read `SETUP_ACCOUNTS.md` §0. You don't need to create every account now; each task tells you when.

## The loop (every task)

1. Claude app → **Code** tab → folder `C:\dev\accel-sathi` → **new session**.
2. If the task is marked **PLAN FIRST** in `PROGRESS.md`, switch to **Plan mode**.
3. Type `/v2-task V1a` (or paste `MASTER_PROMPT.md` with `Task: V1a`).
4. If Claude says **"STOP — human step needed"**, do what it says (`SETUP_ACCOUNTS.md` has the details), paste the key into `.env.local` (and Vercel), then type `done, continue`.
5. Claude builds → tests → starts the site → takes screenshots → commits → merges into `v2` → **pushes to GitHub**.
6. You open the URLs it lists (http://localhost:3000/…) and compare with **"You should see"** in the phase file.
7. Vercel builds a **preview** of the `v2` branch automatically: Vercel dashboard → Deployments → newest `v2` deployment → Visit.
8. Happy → new session for the next task. Not happy → tell Claude in the same session what's wrong.

## Branches (keeps your demo safe)

- `main` = **v1-demo-stable** (Round 2), what judges see until V-final.
- `v2` = the new product. Every task branch merges into `v2` and is pushed.
- `main` only changes in **V0a** (Round 2 merge) and **VFINAL** (the v2 release), and only after you type "go".

## Order and cut lines (estimates)

| Cut line | Tasks | Est. hours |
|---|---|---|
| **A — Core v2** | V0, V1, V2, V3, V4, V6, V9a–c, V11, V12, VFINAL | ≈ 41 |
| **B — Recommended** | A + V5, V7, V8 | ≈ 54 |
| **C — Full** | B + V10, V9d | ≈ 66 |

Follow `PROGRESS.md` top to bottom. Dependencies are listed there; Claude Code refuses tasks whose dependencies aren't ticked.

## If something goes wrong (paste in the same session)

- **A check failed:** "Diagnose the root cause first, tell me in 3 sentences, then fix it. Don't weaken any test. Re-run the full Definition of Done."
- **The session died mid-task (new session):** "/v2-task <ID> RESUME — continue on the existing task branch; compare `git log v2..HEAD` with the phase file; finish only what's left."
- **Off-scope work:** "Stop. Only this task. Put other ideas under 'Later' in your report."
- **The site looks wrong:** "At 390 px, <page> shows <problem>. Fix it, re-run the smoke test and take new screenshots."
- **Production / preview broken:** "The v2 preview shows <error>. Check Vercel build logs (or ask me to paste them). Smallest fix only."
