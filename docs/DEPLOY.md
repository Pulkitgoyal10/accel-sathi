# Accel Sathi — Deployment Guide (Vercel)

This guide provides exact click-by-click instructions for deploying the **Accel Sathi** hackathon prototype to [Vercel](https://vercel.com) as a beginner.

---

## 1. Prerequisites

Before starting, ensure you have:
1. A **GitHub** account ([github.com](https://github.com)).
2. A **Vercel** account ([vercel.com](https://vercel.com)) connected to your GitHub account.
3. Node.js 20+ installed locally.

> [!IMPORTANT]
> **Privacy & Git Hygiene**: Never commit `.env`, `.env.local`, `data/raw`, `source/`, or `smb_leads.csv`. Our `.gitignore` strictly protects these files.

---

## 2. Step 1: Create a Private GitHub Repository & Push

1. Open [github.com/new](https://github.com/new).
2. Set the repository name to `accel-sathi`.
3. Choose **Private** (recommended for hackathon evaluation prior to judging).
4. Do **not** initialize with a README, `.gitignore`, or license (we already have them).
5. Click **Create repository**.
6. In your local terminal, link and push your existing code:

```powershell
# Verify git status to confirm no sensitive files are staged
git status

# Add your GitHub remote (replace YOUR_USERNAME with your GitHub handle)
git remote add origin https://github.com/YOUR_USERNAME/accel-sathi.git

# Ensure your branch is named main
git branch -M main

# Push to GitHub
git push -u origin main
```

---

## 3. Step 2: Import Repository into Vercel

1. Log in to [vercel.com/dashboard](https://vercel.com/dashboard).
2. Click the **"Add New..."** button in the top right and select **"Project"**.
3. Under **"Import Git Repository"**, locate `accel-sathi` and click **"Import"**.
4. Configure the Project:
   - **Project Name**: `accel-sathi` (or a custom name).
   - **Framework Preset**: `Next.js` (detected automatically).
   - **Root Directory**: `./` (default).
   - **Build Command**: `npm run build` (default).
   - **Output Directory**: `.next` (default).

---

## 4. Step 3: Configure Environment Variables

Before clicking "Deploy", expand the **"Environment Variables"** section in Vercel and enter the following keys:

| Environment Variable | Where to Get It | Required / Optional | Default / Recommended Value | Purpose |
|:---|:---|:---:|:---|:---|
| `TOKEN_SECRET` | Generate locally via command below | **Required** | A 64-character hex string (e.g. from `openssl rand -hex 32`) | Cryptographically signs consent and order tokens (fail-closed if missing). |
| `DEMO_TODAY` | Fixed reference date | **Required** | `2026-07-15` | Sets the hackathon simulated "today" date for KYC validity checks. |
| `NEXT_PUBLIC_DEMO_MODE` | Fixed flag | **Required** | `true` | Enables "Simulated" badges and interactive demo-speed features. |
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/) | *Optional* | `AIzaSy...` (or leave empty) | Powers natural language profile extraction and plain-language bundle explanations. If missing, app operates in deterministic template fallback mode. |
| `GEMINI_MODEL` | Google Gemini model identifier | *Optional* | `gemini-3.8-flash` | Primary Gemini model. Automatic single retry on `gemini-3.5-flash-lite` on quota/model error. |
| `UPSTASH_REDIS_REST_URL` | [Upstash Console](https://console.upstash.com/) | *Optional* | `https://...upstash.io` | Distributed Redis REST endpoint for multi-instance rate limiting. If missing, falls back to in-memory store. |
| `UPSTASH_REDIS_REST_TOKEN` | [Upstash Console](https://console.upstash.com/) | *Optional* | `AX...` | Token for Upstash Redis. |

### How to Generate a Secure `TOKEN_SECRET`
Run this one-liner in your terminal to generate a secure 256-bit random key:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the generated output and paste it into the `TOKEN_SECRET` value field in Vercel.

---

## 5. Step 4: First Deploy

1. Click the blue **"Deploy"** button.
2. Vercel will clone the repository, install dependencies, run `npm run build`, and deploy serverless functions.
3. The build completes in approximately 45–60 seconds.
4. When finished, you will see the confetti celebration screen with your live production URL (e.g. `https://accel-sathi.vercel.app`).

---

## 6. Step 5: Post-Deploy Smoke Test Checklist

Open your live deployment URL in a browser and verify each item in this checklist:

### 1. Health Endpoint Check
Visit `https://YOUR_DOMAIN/api/health`.
- Expected Response: HTTP 200 JSON:
```json
{
  "status": "ok",
  "demoToday": "2026-07-15",
  "environment": "production",
  "dataLoaded": true,
  "rateLimiting": "in-memory" // or "upstash" if configured
}
```

### 2. Home Page (`/`)
- Demo disclaimer banner visible at the top: *"Demo with synthetic data. Please do not type real personal or business details."*
- 5-step journey preview cards render.
- No horizontal scroll on mobile viewport.

### 3. Hindi Journey Flow (`/journey`)
- Click the **"हिन्दी"** language toggle in the header.
- On Step 1 (GSTIN), click **"मेरे पास जीएसटी नहीं है / I don't have one"**.
- Confirm notice: *"25 में से 15 प्लान बिना जीएसटी नंबर के मिलते हैं"*.
- On Step 2 (Advisor), select **"दुकान / रिटेल"** with **2 staff**.
- Click **"पारदर्शी कोटेशन देखें"** to reach Step 3 (Quote).
- Verify transparent monthly price: **₹6,642/mo**.
- Accept quote and proceed to Step 4 (Smart KYC).
- Select specimen **K03 (Ganesh Woodcraft)**, review 4 simulated documents, grant DPDP consent, and complete simulated e-Sign.
- Proceed to Step 5 (Tracker), click **"Accelerated Simulation"**, and watch the live tracker animate through Day 0 to Day 7.

### 4. Edge KYC Scenario (`K01`)
- On Step 4, select applicant **K01 (Modern Retail Hub)**.
- Confirm KYC status displays **"Blocked for GST products"** (due to Cancelled GSTIN) with a recommendation to continue with GST-free products.

### 5. Proof & Architecture Pages
- Visit `/impact`: Verify executive funnel, NPS by install band, and scenario tables load with zero raw lead rows.
- Visit `/trust`: Verify the SVG architecture diagram (*Explain, Decide, Forget*) and DPDP 2023 controls render cleanly.

### 6. Rate Limiting Defense
Send 11 rapid requests to the lookup endpoint from PowerShell:
```powershell
for ($i=1; $i -le 11; $i++) {
  Invoke-RestMethod -Uri "https://YOUR_DOMAIN/api/lookup/gstin" -Method POST -ContentType "application/json" -Body '{"gstin":"03PJNXS4821G1ZB"}'
}
```
- Request 11 must return HTTP 429 (`Too Many Requests`) with header `Retry-After: 60`.

### 7. Security Headers Verification
Inspect response headers using curl or browser DevTools:
- `Cache-Control: no-store, no-cache, must-revalidate`
- `Content-Security-Policy` present with cryptographic nonces.
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`

---

## 7. How to Roll Back on Vercel

If you ever need to revert to an earlier deployment:
1. Open your project on [vercel.com/dashboard](https://vercel.com/dashboard).
2. Click the **"Deployments"** tab at the top.
3. Find the previous stable deployment in the list.
4. Click the three dots (`...`) on the right side of that deployment.
5. Select **"Promote to Production"**.
6. Vercel will instantly route 100% of traffic to that deployment with zero downtime.

---

## 8. How to Add a Custom Domain (Optional)

1. In your Vercel project dashboard, go to **Settings** -> **Domains**.
2. Enter your custom domain (e.g. `sathi.airtel-demo.com` or `accelsathi.in`) and click **Add**.
3. Vercel will provide the required DNS records:
   - For an apex domain (`example.com`): Add an `A` record pointing to `76.76.21.21`.
   - For a subdomain (`sathi.example.com`): Add a `CNAME` record pointing to `cname.vercel-dns.com`.
4. Once DNS propagates (typically 1–5 minutes), Vercel automatically provisions a free SSL certificate.
