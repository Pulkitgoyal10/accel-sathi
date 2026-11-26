# AI diagnosis (V6a, 2026-11-27)

Why the AI "was not working" locally, what was checked, and what was changed. Synthetic text only;
no key or other secret was printed or logged.

## Findings (before any change)

| Check | Result |
|---|---|
| `/api/health` | `aiConfigured: true`, `aiModel: gemini-3.7-flash`. The key is present. |
| One real `/api/advisor` call with free text (en) | 2.7 s, `source: template`, `templateReason: GUARD_BANNED_AI_CHOSE`. Extraction worked on the fallback model; the explanation was rejected by the guard. |
| Is `GEMINI_MODEL` a real model id? | Yes. `models.list()` for this key lists `gemini-3.7-flash` (checked through the API, which is what the key can use, not a docs page). |
| What the primary model really answered | **HTTP 429**, quota `GenerateRequestsPerDayPerProjectPerModel-FreeTier` ("retry in 10h31m"). `gemini-3.8-flash` answered the same. |
| What the app logged for it | `MODEL_NOT_FOUND`. Wrong: the classifier treated any message containing the word "model" as a missing model. |
| Other models (one tiny call each) | `gemini-3.5-flash-lite` OK in 0.8 s; `gemini-3.1-flash-lite` OK in 4.6 s; `gemini-3.5-flash` OK but 16.5 s (106 "thinking" tokens to answer "ok"), over the 8 s timeout. |
| Explanation guard (R4) rejection count | **1 of 1** explanation before the fix. The task asked for a count over 10 calls; fewer were made on purpose to protect the free-tier quota. After the fix: 0 rejections in 4 generated explanations (en, hi, pa, hi). This is a small sample, not a rejection rate. |
| Daily cap | In memory, per server instance. On Vercel each instance had its own count, reset on every cold start. |
| Button-only journeys | A second bug: `/api/advisor` asked for an AI explanation only when **free text** had been extracted by AI. Tapping the S2 buttons always showed "Template". |

## Fixes

- Error mapping reads the HTTP status first; a quota message is `QUOTA_EXCEEDED`; 5xx is `UNAVAILABLE`.
- Fallback list: configured model, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`. An unknown id (404)
  moves down the list; 429 or 5xx gets exactly one retry on the next, lighter model; other errors do not retry.
- Timeout stays 8 s per attempt. Gemini 3 models are asked for `thinkingLevel: MINIMAL`.
- Explanation prompt (version `explain-v2`): forbids "I chose" wording and the guard's banned words.
  The guard itself is unchanged.
- The explanation is requested for button-only journeys too.
- Global daily cap in Redis (`ai:cap:<date>`, `AI_DAILY_CAP`), plus 10 model calls per minute per
  signed-in user or guest IP. Over either, the buyer gets the template with the "Template" tag.
- Explanation cache (`cached()`, 24 h). The key hashes bundle items, quantities, prices, setup fee,
  contract, segment, staff, sites, install range, language and prompt version. Staff and sites are in
  it because the text mentions them. Template fallbacks are never cached.

## Real calls after the fix (local production build)

| Call | Result | Time |
|---|---|---|
| en, free text | `ai` | 2.1 s |
| hi, free text | `ai` | 1.9 s |
| pa, free text | `ai` | 2.1 s |
| hi again (explanation cached; extraction still calls the model) | `ai`, identical text | 0.9 s |
| S3 in the browser, Hindi, buttons only | tag "AI-explained" in Hindi | 2.0 s |

All of these were served by `gemini-3.5-flash-lite`, because the primary's daily free quota was used
up. Each request first got a quick 429 from the primary.

## Still open

- **Owner:** either enable billing for the primary model or set `GEMINI_MODEL=gemini-3.5-flash-lite`
  (locally and in Vercel) to skip the wasted first attempt.
- Without `UPSTASH_REDIS_*` (the case locally) the cap and the cache are per instance. The Redis path is
  covered by tests with a fake Redis only.
- The app's progress stepper labels on S3 are still English in Hindi (older than V6).
