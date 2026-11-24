# Master prompt

You normally don't paste this: type `/next-task` in Claude Code, which runs the same text from `.claude/commands/next-task.md`. Paste the block below only if slash commands aren't working.

```
Read, in order: CLAUDE.md, AGENTS.md, plan/1_PROBLEM_AND_SOLUTION.md,
plan/2_SOLUTION_BUILT_AND_VALIDATED.md, plan/BUILD_PLAN.md.

Then:
1. Run `git status` and `git branch`. If the working tree is dirty or a task/* branch is
   not merged into main, stop and tell me.
2. From the BUILD_PLAN.md queue, pick the first unchecked task whose dependencies are all
   checked. Say which one and why. If a dependency is unchecked, name it and stop.
3. git switch main; git pull; git switch -c task/<ID>-<short-name>
4. Follow that task's Prompt exactly. If it says PLAN FIRST, show the plan and wait for
   my "go".
5. Run its full DoD in PowerShell syntax. Never skip, delete or .only a test.
6. All green → tick the box in BUILD_PLAN.md, update
   plan/2_SOLUTION_BUILT_AND_VALIDATED.md as the task says, and commit with
   "Complete <ID>: <name>". Don't merge to main.
   Any red → commit "WIP <ID>: ..." on the branch, stop, and report the failing command
   and output.
7. Final report: what changed (files), DoD results (summary lines), any test
   expectations changed (old → new), anything I need to check by eye, and the exact
   merge commands for me.

Do exactly one task. Don't invent tasks. "It should work" is not a pass.
```
