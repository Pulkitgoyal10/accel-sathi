# Round 3 — Turn the mentor's feedback into the winning plan

**Order:**
- **Step 0:** audio → AI Studio → save the output in the repo.
- **Step 1:** Mentor Integration session (Plan mode) → writes `plan/BUILD_PLAN_3.md` and an updated winning story.
- **Step 2:** a second-opinion session attacks that plan.
- **Step 3:** build the M-tasks with the same loop as before.
- **Step 4:** rehearse.

---

## Step 0 — Put the mentor material in the repo (you)

1. Create the folder `C:\dev\accel-sathi\docs\mentor\`.
2. Save the **whole** AI Studio answer (transcript + all 7 parts + top 10) as `docs\mentor\MENTOR_FEEDBACK.md`.
3. Optional but useful: your own notes on what you felt mattered most, as `docs\mentor\TEAM_NOTES.md`. A few lines in Hinglish is fine.
4. In PowerShell:
```powershell
cd C:\dev\accel-sathi
git switch main
git pull
git status
```
Merge any finished `task/*` branch first, so the plan starts from what's really on `main`.

---

## Step 1 — Mentor Integration (new session, **Plan mode**)

Before pasting, replace `<HOURS LEFT>` with the real hours until judging, and `<DATE/TIME OF JUDGING>` with when you present.

```
You are working in C:\dev\accel-sathi (Windows, PowerShell). We just had a 30-minute
review with our hackathon mentor. Your job: combine the mentor's advice, the judge audit
and what is actually built into ONE final plan that maximises our chance of winning in
the time left. Think like the judging panel AND like the mentor. Be honest when the
mentor's advice is worth less than it sounds, and be bold when it's worth more than we
planned. Do NOT change application code in this session. Only create or edit files under
plan/, docs/mentor/ and docs/audit/.

Time left until judging: <HOURS LEFT> hours (judging at <DATE/TIME OF JUDGING>).
Keep at least 6 hours for rehearsal and a code freeze before that.

PHASE A — CONTEXT (read all of it before judging anything)
 1. Read: CLAUDE.md, AGENTS.md, plan/1_PROBLEM_AND_SOLUTION.md,
    plan/2_SOLUTION_BUILT_AND_VALIDATED.md, plan/BUILD_PLAN.md (Round 1, done),
    plan/BUILD_PLAN_2.md (Round 2, incl. "Review changes"), docs/audit/JUDGE_SCORECARD.md,
    docs/audit/IDEAS.md, docs/audit/WINNING_NARRATIVE.md, docs/DEMO_SCRIPT.md,
    docs/JUDGE_QA.md, docs/mentor/MENTOR_FEEDBACK.md, docs/mentor/TEAM_NOTES.md (if
    present).
 2. Establish the truth on main: git log --oneline -25; which BUILD_PLAN_2 tasks are
    ticked AND actually merged; run npm.cmd run typecheck, npm.cmd run lint,
    npm.cmd test. Report anything ticked that isn't merged, or merged but not ticked.

PHASE B — VERIFY THE MENTOR NOTES
 The notes in MENTOR_FEEDBACK.md were written by another AI from the audio and may be
 wrong or incomplete. For every point in Parts 2–7 and the Top 10, find it in the
 transcript (Part 1) by timestamp. Mark each: CONFIRMED / OVERSTATED / NOT IN
 TRANSCRIPT. Also list anything important in the transcript that the notes MISSED.
 Hindi or Hinglish passages count. Translate them for the table.

PHASE C — TRIAGE EVERY MENTOR POINT
 Write docs/mentor/MENTOR_TRIAGE.md, one table row per mentor point:
  # | mentor point (short) | timestamp | category (Win message / UI / Feature / Tech
  stack / Security / AI / Business / Demo / Pitch) | already built? (yes / partly / no —
  with file path or test as evidence) | judge impact 1–5 | demo visibility 1–5 |
  risk to the working demo 1–5 | hours | verdict | reason.
 Verdicts:
  BUILD       — worth building now; becomes an M-task.
  PITCH       — say it or show it in the demo/deck; no code needed.
  ANSWER      — prepare a Q&A answer (for example a tech we deliberately don't use).
  LATER       — honest roadmap item for the "what's next" slide.
  NO          — breaks a hard constraint or is not worth it; say why politely, in words
                we could say back to the mentor.
 Hard constraints (an idea that breaks one is NO or ANSWER, never BUILD):
  - AGENTS.md rules: no stored personal data, no accounts, no third-party scripts, no
    NEXT_PUBLIC_ secrets, mobile-first, "Simulated" tags, no invented numbers;
  - free tier only, no new paid service, no database of people;
  - must not destabilise the journey that already works.
 NEW TECH STACK SUGGESTIONS get extra care. For each one, state:
  - what problem it solves for THIS build, and whether we already solve it (with what);
  - replace vs add; migration risk this close to judging; free-tier reality (check the
    current docs on the web; don't rely on memory);
  - verdict: adopt now (only if additive, small and demoable), mention as roadmap, or
    "answer if asked" — with a 2-sentence answer we can give a judge.
  A stack swap (framework, database, hosting, auth) this late is almost always ANSWER or
  LATER. Say so plainly unless the evidence says otherwise.
 NEW INTERFACE IDEAS: say which screen, and whether it can be done without touching
 the rules in src/domain. Check the current look in docs/audit/screens/ and take fresh
 390x844 screenshots of any screen you propose to change (npm.cmd run build, start the
 server, reuse docs/audit/walk.mjs), saved in docs/mentor/screens/before/.

PHASE D — ONE PLAN: plan/BUILD_PLAN_3.md
 Merge into ONE queue: the mentor BUILD items + every unchecked BUILD_PLAN_2 task (keep
 its ID, e.g. R2b, and re-justify its place: keep, shrink or drop).
 Use EXACTLY the format of plan/BUILD_PLAN_2.md: the same "Rules for the agent" (copied),
 the same CHECKS block, a queue table (ID M1, M2, … or the carried-over R-ID | Task |
 Tier MUST/SHOULD/COULD | Depends on | Est. | Status [ ]), a "Cut line" under the table,
 and for every task: "why" (which mentor point # and/or audit finding, and which judge
 it convinces), a self-contained Prompt block, a Definition of Done with exact
 PowerShell commands and at least one test that PROVES the claim (not just "renders"),
 and a Resume line. Mark anything risky or touching src/domain, an API route or
 Step3Quote.tsx as PLAN FIRST.
 Ordering rule: (1) anything that could embarrass us live (security holes, wrong
 prices, broken buttons, English on the Hindi path); (2) the mentor's "how we win"
 items; (3) highest impact-per-hour. The last task is always "M-final: re-verify
 everything + update the status file, demo script, JUDGE_QA and the narrative".
 Fit the realistic build hours within <HOURS LEFT> minus 6 h of rehearsal. Note which
 tasks edit the same files, and order them so the branches don't conflict.

PHASE E — THE WINNING STORY v2
 Write docs/mentor/WINNING_NARRATIVE_v2.md, starting from docs/audit/WINNING_NARRATIVE.md
 and the mentor's "how to win" and "how to tell it" points:
  - the one-sentence pitch (and a Hindi version);
  - the 5-minute demo, beat by beat: what's on screen | what we say | which mentor point
    or judge it serves | the fallback if it fails live;
  - the 3 "wow" moments, and exactly when they happen;
  - the deck outline (slide by slide, titles plus one line each), only numbers from
    src/data/aggregates.json or the live site, targets labelled as targets;
  - the top 12 Q&A, including every weakly-answered mentor question and every
    tech-stack suggestion we chose not to adopt, each answer grounded in a file or test;
  - a "what's next" roadmap slide built from the LATER items.
 Follow the wording rules in plan/1_PROBLEM_AND_SOLUTION.md §9.

PHASE F — QUESTIONS FOR US
 docs/mentor/OPEN_QUESTIONS.md: anything we must confirm with the mentor or decide as a
 team, each with your recommended answer.

FINISH
 - Update CLAUDE.md and plan/next-task.md so the active queue is plan/BUILD_PLAN_3.md
   (BUILD_PLAN.md and BUILD_PLAN_2.md become history).
 - Commit everything on branch mentor/round3 with the message "Round 3: mentor feedback
   integrated into BUILD_PLAN_3". Don't merge, don't push.
 - Reply with: (1) the 5 mentor points that matter most and your verdict on each,
   (2) tech-stack suggestions and your verdict on each, (3) the BUILD_PLAN_3 table with
   the cut line, (4) the 3 wow moments, (5) the decisions you need from me.
```

**You then:**
- Read its reply, `docs\mentor\MENTOR_TRIAGE.md` and the new plan.
- If you disagree with a verdict, tell it in the same session, for example *"The mentor was very firm about X; move it to BUILD"*, and let it update the plan.

---

## Step 2 — Second opinion (new session, about 20 min)

```
You did NOT write plan/BUILD_PLAN_3.md, docs/mentor/MENTOR_TRIAGE.md or
docs/mentor/WINNING_NARRATIVE_v2.md. Read them, plus docs/mentor/MENTOR_FEEDBACK.md
(including the transcript), AGENTS.md, plan/2_SOLUTION_BUILT_AND_VALIDATED.md and
docs/audit/JUDGE_SCORECARD.md, and check them against the actual code. Act as the
toughest judge in the room and as a senior engineer who must ship this in <HOURS LEFT>
hours. Don't change application code.
1. Did the triage misread or under-rate anything the mentor clearly stressed? Check it
   against the transcript timestamps.
2. Which tasks aren't worth their hours or risk breaking the working demo? Cut, shrink
   or reorder.
3. Is any tech-stack verdict wrong? Verify free-tier and effort claims against current
   docs.
4. Is every Definition of Done strong enough to prove the claim?
5. Does the demo story have one beat that's weak or likely to fail live? Fix it.
Then edit plan/BUILD_PLAN_3.md and WINNING_NARRATIVE_v2.md directly, add a "Review
changes" section at the bottom of BUILD_PLAN_3.md listing each change with its reason,
and commit on the same mentor/round3 branch.
```

**You then** merge it:
```powershell
git switch main
git merge --ff-only mentor/round3
Copy-Item plan\next-task.md .claude\commands\next-task.md -Force
git add .claude
git commit -m "Point next-task at BUILD_PLAN_3"
git push
```

---

## Step 3 — Build loop (one new session per task)

Type `/next-task M1` (then the next ID), or paste:

```
You are working in C:\dev\accel-sathi (Windows, PowerShell). Read, in order:
CLAUDE.md, AGENTS.md, plan/1_PROBLEM_AND_SOLUTION.md,
plan/2_SOLUTION_BUILT_AND_VALIDATED.md, plan/BUILD_PLAN_3.md (incl. "Review changes"),
docs/mentor/MENTOR_TRIAGE.md, docs/mentor/WINNING_NARRATIVE_v2.md.

Task: <ID>

Rules:
1. Do exactly this ONE task. If its dependencies aren't ticked in BUILD_PLAN_3.md, stop
   and tell me.
2. git status must be clean and no unmerged task/*, audit/* or mentor/* branch may
   exist; otherwise stop. Then: git switch main; git pull; git switch -c task/<ID>-<short-name>
3. Follow the task's Prompt exactly. If it says PLAN FIRST, show the plan and wait for
   my "go".
4. Before running the DoD, review your own diff twice: once as the mentor (does this
   deliver what they asked for, per the cited transcript timestamp?) and once as the
   judge named in "why". Check it on screen at 390 px. Fix anything weak or ugly.
5. Run the full DoD with npm.cmd / npx.cmd. Never delete, skip or .only a test; list
   changed expectations as old → new with a reason.
6. Green → tick the box in BUILD_PLAN_3.md, update
   plan/2_SOLUTION_BUILT_AND_VALIDATED.md, and commit "Complete <ID>: <name>". Don't
   merge or push.
   Red → commit "WIP <ID>: ..." and report the failing command and output.
7. No invented numbers; never print .env.local values.
8. Report: DoD results (one line each), files changed, old → new expectations, what I
   should look at in the browser, and the merge commands.
```

After each task: look at it in the browser, then tell Claude *"Reviewed, merge into main and push"*. Start a new session for the next one. The recovery prompts in `PLAYBOOK_2_DAYS.md` section 7 still apply.

---

## Step 4 — Rehearse with the mentor's eyes (after M-final, code frozen)

```
Read docs/mentor/MENTOR_FEEDBACK.md, docs/mentor/WINNING_NARRATIVE_v2.md,
docs/DEMO_SCRIPT.md, docs/JUDGE_QA.md and plan/2_SOLUTION_BUILT_AND_VALIDATED.md. Don't
change code. First, play our mentor: list every point they raised and tell me which are
now visibly handled in the build and the story, and which aren't. Then play the
toughest judge: ask me 12 hard questions one at a time. After each answer, score it 1–5,
flag any claim beyond what the status file says is VALIDATED, and give me a tighter
2-sentence answer.
```
