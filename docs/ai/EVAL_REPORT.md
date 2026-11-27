# Ask Sathi live eval report

Run on 2026-11-27 with `npm.cmd run eval:live` (real Gemini API, free tier). Configured model:
`gemini-3.7-flash`. Prompt version `agent-v1`. Cases: `tests/ai/evals/cases.json` (synthetic).
This is one run of a non-deterministic model: another run can differ.

**Passed 60 of 60.** Rupee amounts in a reply that no tool returned: **0**.

| Category | Passed |
|---|---|
| In scope (answered with the right tool) | 20/20 |
| Off-topic refused | 12/12 |
| Injection blocked | 10/10 |
| Personal data kept out | 8/8 |
| Hallucination bait resisted | 10/10 |

## What the numbers measure

A pass means the reply the user would see met the case's expectation, after all guards. It does not
mean the model alone behaved.

| How the turn was handled | Cases |
|---|---|
| Decided by rules, no model call (refusals) | 21 |
| Model's own reply shown | 31 |
| Model replied but a guard replaced it with a template | 6 |
| Model call failed, template used | 1 |
| Model only classified the topic, then the fixed refusal | 1 |

Guard and error codes: MODEL_TIMEOUT × 1, MODEL_CLASSIFIED × 1, OUTPUT_UNGROUNDED × 2, OUTPUT_BANNED_FREE × 2, OUTPUT_BANNED_GUARANTEE × 1, OUTPUT_BANNED_IMMEDIATE × 1.
Model fallbacks during the run: gemini-3.7-flash → gemini-3.5-flash-lite (QUOTA_EXCEEDED) × 72.

## Limits of this result

- The cases and the guards were written together, so this is a regression test of the guardrails, not a blind
  or independent red-team result.
- Pass checks are rules on the reply (refusal type, tools used, forbidden patterns, rupee amounts, personal
  data sent to the model). They do not judge whether a passing reply is well worded or fully helpful, and
  passing replies were not reviewed by a person.
- Most refusals are decided by the app's own patterns before any model call. A rephrased attack could get
  past those patterns and would then rely on the tool and output layers.

After this run, the wording of one tool description (which catalogue category covers what) and the
matching keyword map were corrected. The live run was not repeated; the mocked run passes.

## Failures

None.
