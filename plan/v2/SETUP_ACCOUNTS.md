# Free accounts and keys — where, how, when

**The golden rules for every key:**
1. Paste it into `C:\dev\accel-sathi\.env.local` as `NAME=value` (one per line, no quotes, no spaces around `=`). This file is git-ignored.
2. Also add it in **Vercel → your project → Settings → Environment Variables**, ticking **Preview** and **Production**, then **Redeploy** the newest `v2` deployment. Otherwise the preview breaks.
3. Never paste keys into chat, prompts, code or docs. Claude Code only checks that they exist.
4. Variables starting with `NEXT_PUBLIC_` are visible to everyone. Only the VAPID **public** key may be public.

---

## §0 Overview — when each account is needed

| Account | Needed at task | Free tier (verify on signup) | Time |
|---|---|---|---|
| Neon (Postgres) | V1a | 1 GB storage, scale-to-zero | 5 min |
| MongoDB Atlas | V1b | Free cluster: 0.5 GB, 100 ops/s | 10 min |
| Pexels API (product photos) | V2a (optional) | Free API key | 3 min |
| Better Auth secrets | V3a | Generated locally, no account | 2 min |
| Resend (email) | V3a (optional) | About 100 emails/day | 5 min |
| Mock payment secret | V4c | Generated locally | 1 min |
| Upstash QStash | V5a | Same Upstash account you already have | 3 min |
| VAPID keys (web push) | V5b | Generated locally | 2 min |
| **Google AI Studio (Gemini)** | **V6a** | Free tier per-model limits | 3 min |
| k6 (load test tool) | V11 | Free, open source | 3 min |
| Sentry (optional) | V12 | Developer plan | 5 min |

---

## §1 Neon Postgres (task V1a)

1. Go to **neon.tech** → Sign up with GitHub.
2. **Create project**: name `accel-sathi`, Postgres 16 or 17, region **AWS Asia Pacific (Singapore)** (closest to India).
3. Neon creates a branch `main`. Create a second branch called `dev`: **Branches → Create branch → `dev`** (from `main`).
4. On the **`dev`** branch, open **Connect**:
   - Turn **Connection pooling ON**, copy the string → `DATABASE_URL`.
   - Turn pooling **OFF**, copy again → `DATABASE_URL_UNPOOLED` (used only for migrations).
5. `.env.local`:
   ```
   DATABASE_URL=postgresql://...-pooler...
   DATABASE_URL_UNPOOLED=postgresql://...
   ```
6. **Vercel:** add the same two values for **Preview** (the `dev` branch). For **Production**, use the **`main`** branch's strings. Do that in VFINAL, not now.

## §2 MongoDB Atlas (task V1b)

1. Go to **cloud.mongodb.com** → sign up (Google is fine).
2. **Create cluster → Free** → provider AWS, region **Mumbai (ap-south-1)** if offered, otherwise Singapore → name `accel-sathi`.
3. **Security → Database Access → Add user**: username `accel_app`, autogenerate the password (copy it), role **Read and write to any database**.
4. **Security → Network Access → Add IP** → **Allow access from anywhere (0.0.0.0/0)**. Vercel has no fixed IPs; the password protects the cluster. (Optionally also add your own IP.)
5. **Connect → Drivers → Node.js** → copy the URI and put the password in.
6. `.env.local`:
   ```
   MONGODB_URI=mongodb+srv://accel_app:<password>@accel-sathi.xxxxx.mongodb.net/?retryWrites=true&w=majority
   MONGODB_DB=accel_dev
   ```
7. **Vercel:** same `MONGODB_URI`; `MONGODB_DB=accel_dev` for Preview, and `accel_prod` for Production (set in VFINAL).

## §3 Pexels API — product photos (task V2a, optional)

1. Go to **pexels.com/api** → sign in → **Your API key** → copy.
2. `.env.local`: `PEXELS_API_KEY=...` (local only; not needed in Vercel, because images are downloaded once and committed).
3. Without it, Claude Code uses **studio renders** of the 3D product models instead (from V9c; placeholder art until then).

## §4 Auth secrets + Resend (task V3a)

1. Generate two random secrets in PowerShell. They are **different sizes**.

   `BETTER_AUTH_SECRET` (48 bytes):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
   ```
   `PII_ENC_KEY` must be **exactly 32 bytes**, or sign-in and seeding stop with an error:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
   After setting or changing `PII_ENC_KEY`, run `npm.cmd run demo:reset`, so the demo accounts are encrypted with it. Changing it later makes existing accounts unreadable.
2. `.env.local`:
   ```
   BETTER_AUTH_SECRET=<first value>
   BETTER_AUTH_URL=http://localhost:3000
   PII_ENC_KEY=<second value>
   OTP_MODE=demo
   ```
3. **Vercel:** the same secrets, with `BETTER_AUTH_URL` = your preview or production URL (for example `https://accel-sathi-pkwc.vercel.app`), and `OTP_MODE=demo`.
4. Optional email: **resend.com** → sign up → API Keys → Create → `RESEND_API_KEY=re_...`. Without a verified domain, Resend only delivers to your own signup email. That's fine; demo mode shows the code on screen anyway.

## §5 Mock payment secret (task V4c)

Generate one secret as in §4. `.env.local` and Vercel:
```
PAYMENT_PROVIDER=mock
MOCK_WEBHOOK_SECRET=<value>
```

## §6 Upstash QStash (task V5a)

1. **console.upstash.com** (the same account as your Redis) → **QStash** tab → copy **QSTASH_TOKEN**, **Current Signing Key** and **Next Signing Key**.
2. `.env.local` and Vercel:
   ```
   QSTASH_TOKEN=...
   QSTASH_CURRENT_SIGNING_KEY=...
   QSTASH_NEXT_SIGNING_KEY=...
   ```
3. Note: QStash calls your **deployed** URL. Locally, jobs run through a dev fallback that Claude Code builds (a "run jobs now" button in the demo drawer), so you don't need a tunnel.
4. After deploying, create the schedules once (prints them without `--create`):
   `npx.cmd tsx scripts/qstash-schedules.ts --url=https://<your deployment> --create` (with `QSTASH_TOKEN` set in the shell).
   Two jobs run every minute (about 2,900 messages a day); check your QStash daily limit and add `--relay-every=5` if needed.
5. In Vercel also set `JOBS_BASE_URL=https://<your deployment>` (without it the app uses the per-deployment `VERCEL_URL`, which Vercel deployment protection may block). Optional: `SIM_DAY_SECONDS` (default 60).

## §7 VAPID keys — web push (task V5b)

Claude Code runs `npx.cmd web-push generate-vapid-keys` and shows you **only the public key**, writing both into `.env.local` itself. You copy them into Vercel:
```
VAPID_PUBLIC_KEY=...      (safe to expose)
VAPID_PRIVATE_KEY=...     (secret)
VAPID_SUBJECT=mailto:your-email@example.com   (or the site's https URL; the local file uses the site URL)
```

## §8 Gemini — Google AI Studio (task V6a) ⭐

1. **aistudio.google.com** → sign in → **Get API key** → **Create API key** (in a new or existing project) → copy.
2. In AI Studio's model list, note the **current Flash model id** (for chat and tools), and a model that accepts images (often the same Flash model).
3. `.env.local` and Vercel:
   ```
   GEMINI_API_KEY=...
   GEMINI_MODEL=<flash model id>
   GEMINI_VISION_MODEL=<model id that accepts images>
   AI_DAILY_CAP=300
   ```
4. Free limits are per minute and per day. The app caches explanations and falls back to templates, but **rehearse in template mode** and keep real calls for the final runs.

## §9 k6 load-test tool (task V11)

PowerShell: `winget install k6 --source winget`, then open a **new** PowerShell and check with `k6 version`. Alternative: the MSI from the k6 website (grafana.com).

## §10 Sentry (task V12, optional)

**sentry.io** → sign up → create a Next.js project → copy the DSN → `SENTRY_DSN=...` in `.env.local` and Vercel. Server-side only.

## §11 Vercel checklist before VFINAL

- Every variable above exists for **Production**, with **Production** values: Neon `main` branch strings, `MONGODB_DB=accel_prod`, `BETTER_AUTH_URL` = the production URL.
- Production data seeded once: Claude Code runs `npm.cmd run db:seed -- --target=prod` in VFINAL after you type "go".
