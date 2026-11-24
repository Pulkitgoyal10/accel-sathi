# What only you (the team) can do

Claude Code builds and checks its own boxes. You decide what's ready to show a judge.

## Once, before the first session
- [ ] `cd C:\dev\accel-sathi`, then `git status`. Commit the new plan files:
      `git add CLAUDE.md plan .claude; git commit -m "Add build plan"; git push`
      (This also pushes the commit `main` was already ahead by.)
- [ ] Vercel project linked to the GitHub repo.
- [ ] Vercel env vars: `TOKEN_SECRET` (Sensitive), `DEMO_TODAY=2026-07-15`, `NEXT_PUBLIC_DEMO_MODE=true`, `GEMINI_API_KEY` (Sensitive), `GEMINI_MODEL`, `AI_DAILY_CAP`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (Sensitive). Never prefix a secret with `NEXT_PUBLIC_`.
- [ ] Free Upstash Redis database created, if you don't have one yet. T7's live feed only works across serverless instances with it.
- [ ] Optional: Vercel MCP in Claude Code: `claude mcp add --transport http vercel https://mcp.vercel.com`, then `/mcp` to sign in.

## The loop, every task
1. In PowerShell: `cd C:\dev\accel-sathi; git switch main; git pull`, then `claude`
2. Type `/next-task`
3. For PLAN FIRST tasks (T2, T4, T7): read the plan. Reply `go`, or correct it.
4. When it reports green, run `git diff main...HEAD --stat` and skim the diff.
5. Look at it yourself: `npm.cmd run dev`, then open http://localhost:3000 on a phone-sized window.
6. Merge: `git switch main; git merge --ff-only task/<branch>; git push`
7. In Claude Code, type `/clear` (fresh context), then `/next-task` again.
8. If it reports red: read the failure. Either say "fix it" in the same session, or stop and ask for help. Don't start the next task on top of a red one.

## Things Claude Code can't do
- [ ] Native-speaker review of the new Hindi and Punjabi strings (`docs/I18N_REVIEW.md`).
- [ ] After T2, **re-reconcile the deck prices**: bundle prices change. Quote only what the live site shows.
- [ ] Decide the cut line from the real hours left (BUILD_PLAN "Cut line").
- [ ] Test on a real Android phone in Chrome: voice in Hindi, full journey, then `/console`.
- [ ] Rehearse the demo at least twice, mostly in template mode to save Gemini quota. Trigger the AI fallback on purpose once.
- [ ] Open the production URL 5 minutes before your slot (warm-up).
- [ ] Have the line "illustrative of general norms, not a legal opinion" ready for GST/DoT questions.
- [ ] Final 5-minute check: every ticked box matches what the deployed site actually does.

## The demo story these tasks give you (90 seconds)
1. **Kirana owner, Hindi, no GSTIN** → S3: one broadband (AirFiber, 2-day install) + one line. Price near the segment's typical spend. Tap "Why this one?" to show the TOPSIS breakdown.
2. **Same journey as a clinic** → a different bundle (adds failover + static IP). The rules didn't move; the fit did.
3. **/trust** → the rule table is generated from the running registry; lint fails the build if AI code touches the rules.
4. **/console** → the order you just placed appears live, with segment and products only, no identity.
5. **/browse** → 15 of 25 products need no GSTIN, worked out by the same rule.
