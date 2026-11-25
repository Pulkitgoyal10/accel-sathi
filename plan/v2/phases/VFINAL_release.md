# Phase VFINAL — Gate, phone test, release v2 to production — PLAN FIRST

**Why:** only a fully verified v2 replaces `v1-demo-stable`. If the gate fails, judges see v1 and v2 is shown as "next release" on the preview URL.

**You first:**
- every Production env var set in Vercel (`SETUP_ACCOUNTS.md §11`)
- an Android phone with Chrome ready
- about 1 hour

## VFINAL — Release

**Task instructions:**
```
This task may push to main ONLY after I type "go" at step 4.
1. Full gate on v2, local: CHECKS; npm.cmd run eval; the full E2E on Mobile-390x844,
   Mobile 360x800, Desktop-1280x800; npm.cmd run lighthouse (budgets); the k6 local
   smoke (10 VUs, 1 min); seed tests.
2. Preview gate: the @smoke + @prod suites against the v2 Vercel preview URL (I'll paste
   it); health deep check there.
3. Docs: plan/2_SOLUTION_BUILT_AND_VALIDATED.md fully rewritten for v2 (honest
   VALIDATED / BUILT, UNVERIFIED / SIMULATED / Demo data); docs/DEMO_SCRIPT.md v2 (5-
   minute flow using the personas: Ramesh kirana in Hindi → products → Ask Sathi → cart
   → pay; Dr. Kavya account + notifications; Gurpreet KYC → Arjun console approve;
   /impact live; /trust + /break-it + /verify; scale slide numbers from
   docs/scale); docs/JUDGE_QA.md v2; README; the deck numbers list (only from the
   site, aggregates.json and docs/scale).
4. Show me a release checklist and wait for "go". Then: merge v2 → main (no
   fast-forward if needed; no force); run the production migrations against the Neon
   main branch (DATABASE_URL_UNPOOLED for prod, which I will put in .env.production.local
   — never commit it); seed prod with ALLOW_PROD_SEED=yes npm.cmd run db:seed --
   --target=prod; mongo:indexes for accel_prod; git push origin main; wait for my
   confirmation that Vercel production is Ready; run the production @prod smoke; tag
   v2-demo and push the tag.
5. Write docs/v2/RELEASE_NOTES.md and the rollback steps (redeploy v1-demo-stable from
   the Vercel dashboard: Deployments → the v1 deployment → Promote to Production).
```

**You do during this task:**
1. Open the v2 preview on your **Android phone**, in Hindi: run the Ramesh flow end to end, then Ask Sathi with voice, then a product page in 3D.
2. Tell Claude Code what you saw. Only then type **go**.

**You should see:** the production URL now runs v2. Run `npm.cmd run demo:reset` before every rehearsal and before the live demo. Rollback is one click in Vercel if anything goes wrong on the day.
