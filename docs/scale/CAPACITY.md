# Capacity sheet: 1 lakh users a month (task V11)

**Everything here is an estimate** unless it says "measured". Prices were read from the providers' pages on
2026-11-27.

## Assumptions (estimates)
| Input | Value |
|---|---|
| Users a month | 1,00,000 |
| Active on a day (10%) | 10,000, one session each |
| Sessions a month | 3,00,000 |
| Requests per session | about 20: 12 pages, 8 API calls |
| Requests a month | about 60 lakh (6 million) |
| Peak hour (15% of a day) | 30,000 requests, about **8.3 a second** |
| Sessions that check out | 5% (15,000 orders a month) |
| Sessions that use Ask Sathi | 20% |

**Against the load test (measured, local):** it averaged 42 requests a second with no errors, about 5 times this
peak average. That was a laptop, not Vercel, and bursts inside the peak hour will be higher than the average.

## Per-request cost
| Item | Value | Source |
|---|---|---|
| Postgres queries: page, quote, mocked agent | 0 | measured (warm) |
| Postgres queries: one full sign-in and checkout | 53 (4 + 14 + 9 + 8 + 8 + 10) | measured |
| Postgres queries per average session | about 5, including some signed-in reads | estimate |
| Mongo commands | 11 in 16,708 requests | measured |
| Redis commands per session | 20 to 60 (a rate-limit check per API call, plus cache and cart reads) | **estimate: Redis was not in the test** |
| Model calls per Ask Sathi turn | 1 or more; 2,000 input and 400 output tokens per call | estimate |
| Page response size | about 115 KB average, before compression | measured (total bytes over page requests, so slightly high) |
| Serverless route files and pages | 50 route files and 22 pages in the repo | counted; not the number Vercel will show |

## Monthly use against free limits
| Service | Estimated use | Free limit | Fits free? |
|---|---|---|---|
| Vercel function calls | about 60 lakh | 10 lakh (Hobby) | No |
| Vercel data transfer | about 600 GB (2 MB a session with first-load files) | 100 GB | No |
| Vercel active CPU | 50 to 100 hours (30 to 60 ms a request) | 4 hours | No |
| Neon compute | 183 to 730 CU-hours (0.25 to 1 CU, always awake) | 100 CU-hours | No |
| Neon storage | under 1 GB in the first month | 1 GB per project | Only at first |
| Upstash Redis commands | 60 lakh to 1.8 crore | 5 lakh | No |
| QStash messages | about 3,600 a day with schedules and orders | 1,000 a day | No |
| MongoDB Atlas | far below 100 operations a second | 512 MB, 100 ops/s | Yes (no backups) |
| Gemini | about 60,000 turns wanted | the app caps calls at 300 a day | Only with the cap |

## Estimated monthly cost (US$)
| Service | Low | High | How |
|---|---|---|---|
| Vercel Pro | 20 | 25 | $20 plan with $20 usage credit; calls from $0.60 per 10 lakh, CPU from $0.128 an hour, memory from $0.0106 per GB-hour. What Pro includes for calls was not shown on the page |
| Neon Launch | 19 | 78 | $0.106 per CU-hour, $0.35 per GB-month |
| Upstash Redis | 10 | 36 | fixed 250 MB plan, or $0.20 per 1 lakh commands |
| QStash | 1 | 3 | $1 per 1 lakh messages |
| MongoDB Atlas | 0 | 8 | M0 free, or Flex from $8 |
| Gemini Flash-Lite | 0 | 145 | $0.30 input and $2.50 output per 10 lakh tokens, about $0.0016 a call. High: cap raised to 3,000 a day. $15 at today's cap |
| **Total** | **50** | **295** | |

Not included: SMS or email for sign-in codes (no provider is connected yet), a real payment gateway, KYC providers,
domain, error monitoring, support, taxes. The vision model for documents is assumed to be inside the Gemini cap.

## Upgrade path
1. Load test the preview, now that `vercel.json` places the functions in Singapore, next to Neon (see `LOAD_TEST.md`).
2. Move to Vercel Pro and Neon Launch. Whether Vercel Hobby allows commercial use was not stated on the pages read.
3. Connect Upstash Redis in the load test and measure real commands per session; pick the fixed or per-command plan.
4. Set `AI_DAILY_CAP` from a budget. Over the cap, users get template answers, not errors.
5. Later: fewer queries per checkout step, MongoDB Flex for backups.

## Price sources (read 2026-11-27)
[Vercel](https://vercel.com/pricing) · [Neon](https://neon.com/pricing) ·
[Upstash Redis](https://upstash.com/pricing/redis) · [QStash](https://upstash.com/pricing/qstash) ·
[MongoDB Atlas](https://www.mongodb.com/pricing) ·
[Gemini](https://ai.google.dev/gemini-api/docs/pricing) (the price used is for `gemini-3.5-flash-lite`)

Rupee figures use **₹90 per US$, an assumption** (the exchange rate was not checked).

**At 1 lakh users/month the estimated bill is ₹4,500 – ₹27,000/month (estimate).**
