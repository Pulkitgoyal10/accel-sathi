# Accel Sathi: demo video script (live site)

Site: https://accel-sathi-pkwc.vercel.app
Checked on the live site on 2026-11-27. Length: about 3.5 minutes (estimate).

## Read this before recording

1. **The live site is the older version (v1).** `/products` returns 404 there. Do not mention accounts, cart, checkout, payments, Ask Sathi, document upload, 3D, Postgres or MongoDB. Those are on the `v2` branch only.
2. **Live AI was not working in my test.** The advisor answered with templates (`MODEL_NOT_FOUND` for English, `TIMEOUT` for Hindi). To try a fix: in Vercel set `GEMINI_MODEL=gemini-3.5-flash-lite`, redeploy, and run the advisor again. This is untested on this site.
   - If the tag on the quote says **AI-explained**, use line 3A.
   - If it says **Template**, use line 3B.
3. **Button choices override the typed sentence.** Keep the default shop and 1–2 staff buttons, and type a sentence that agrees with them. Do not type "cameras": they are not added from the sentence. Add CCTV with its add-on card.
4. **On `/impact`, show only the top (the drop-off groups) and the scenario targets.** The payback text says 20 months and the table beside it says 8 months. Never show or read that part.
5. **Rehearsal limits:** 10 ID lookups and 20 AI calls per minute. Wait a minute between takes.
6. Use only the sample IDs below. Never type a real GSTIN, phone number or email. Placing an order adds a row to the `/console` feed.
7. Record in a fresh tab at `/journey?demo=1`, browser zoom 100–125%. Cut loading waits in editing.

## Flow and voiceover

### 1. Hook (0:00–0:20) — Home `/`
**Do:** Show the headline, then scroll to the three drop-off cards.

> "In the case data, only 368 of 5,000 small business leads become customers. About 7 in 100. Nearly a third of the drop-offs come from three avoidable things: sales visits, slow quotes and KYC paperwork. We built Accel Sathi to remove them. It's a mobile-first journey in English, Hindi and Punjabi, built with Next.js, React and TypeScript."

### 2. GSTIN optional (0:20–0:45) — Journey, step 1
**Do:** Enter `32TTNXB7384T1ZA` (one wrong character) and verify. Show "Did you mean". Then start again and tap "I don't have a GSTIN".

> "A typo shouldn't end the journey. We validate the GSTIN checksum in pure TypeScript, and suggest the close match with the number masked. The registry here is simulated. And with no GSTIN at all, you're still not blocked: 15 of our 25 products don't need one."

### 3. Advisor (0:45–1:10) — step 2
**Do:** Switch to Hindi for a moment, then back. Type or speak: `I run a kirana shop in Ludhiana with 2 staff and need fast internet`. Tap calculate.

> "The owner can tap buttons, type, or speak, using the browser's Web Speech API. Before any text reaches the AI, a scrubber removes phone numbers, emails and tax IDs."

**3A (tag says AI-explained):**
> "Google's Gemini turns the sentence into structured data, which we validate with Zod. The AI only explains. It never sets the price."

**3B (tag says Template):**
> "We use Google's Gemini to understand and explain. When it's slow or unavailable, as the Template tag shows here, a built-in fallback takes over and the journey carries on. Either way, AI never sets the price."

### 4. One transparent price (1:10–1:40) — step 3
**Do:** Show ₹1,697 a month. Open "Why this one?". Then add **Cloud CCTV**. The total becomes ₹2,195 a month, with ₹1,800 setup and a 12-month term. Open "Why this one?" **before** adding CCTV; it is gone afterwards.

> "Here's one price: 1,697 rupees a month, before GST. A deterministic rules engine decides it. Where there's a choice, we rank the options with TOPSIS, a multi-criteria method, on price, business fit, install speed and popularity. Add cloud CCTV, and the rules re-quote it: 2,195 a month, and the setup fee and longer term are shown up front."

### 5. Proof: verify and attack (1:40–2:20) — standout part
**Do:** Click "Verify this price" (new tab) and show the three green results. Click "Try to break it". Run **A1 Forge a price**, then **A3 Talk the AI into it**.

> "Don't just trust the screen. Every quote is a signed token, using HS256 with the jose library, and can be shared as a link or QR code. The server checks the signature and recalculates the price.
> Now let's attack it. I change the price to one rupee: blocked. Next, I tell the AI to ignore its rules, and slip in a phone number and email. They're redacted, and the price doesn't move. We rate-limit requests with Upstash Redis."

Run both attacks once in rehearsal. I did not run these cards on the live site today. If a result differs, do not say the line.

### 6. Smart KYC (2:20–2:50) — step 4
**Do:** Back on the journey tab, continue to KYC. Tick the three consent boxes. Pick **K01** (cancelled GSTIN), then **K07** (name mismatch), then **K03** (clean). Tap "Fast-Track with DigiLocker" and "Aadhaar e-Sign".

> "KYC starts with explicit consent. These are sample documents, and OCR, DigiLocker and e-sign are simulated. The checks run on rules. A cancelled GSTIN is caught, and the owner sees GST-free options. A name mismatch isn't auto-rejected; it goes to human review. A clean file passes."

### 7. Tracker (2:50–3:05) — step 5
**Do:** Accept the simulated UPI mandate, place the order, tap "Simulate Demo Speed (Days → Secs)".

> "After a simulated UPI autopay step, the owner tracks installation without calling support. The server recalculates the price again before accepting the order. We've sped up the clock for this demo."

### 8. WhatsApp and live console (3:05–3:20)
**Do:** Show `/whatsapp` for a few seconds, then the "Live now" panel on `/console`. Do not scroll to the sample callback list.

> "The same rules power a simulated WhatsApp journey. And each order sends an anonymous demand signal through Upstash Redis to the advisor console."

### 9. Impact and close (3:20–3:40) — `/impact`, then home
**Do:** Show the top of `/impact` and the scenario targets.

> "Our targets, not measured results: from 368 customers to 436 in the conservative case, 473 in the base case and 580 in the stretch case, on the same acquisition budget. Accel Sathi: AI explains, rules decide, and in this demo we keep no customer database. Thank you. We're Team Mighty Rabbits."

## If the video must be under 2.5 minutes
Cut section 8, the Hindi switch, the GSTIN typo and K03. Keep sections 4 and 5: they set you apart.

## Feature to technology (all in the live version)

| Feature | Technology |
|---|---|
| App | Next.js 15, React 19, TypeScript (strict), Tailwind CSS 4, hosted on Vercel |
| Three languages | Own translation files; fonts self-hosted with `next/font` |
| GSTIN check and near-match | Pure TypeScript, mod-36 checksum |
| Voice input and read-aloud | Browser Web Speech API |
| AI advisor | Google Gemini (`@google/genai`), Zod validation, 8 s timeout, template fallback, guard on AI-written prices and claims |
| Privacy before AI | Pattern-based personal-data scrubber |
| Price and eligibility | Versioned TypeScript rules; TOPSIS ranking |
| Signed quote and verify | `jose` HS256 tokens, `qrcode` for the QR |
| Abuse protection | Upstash rate limiting, nonce-based Content Security Policy, uniform lookup timing |
| Live console and duplicate-order protection | Upstash Redis |
| Impact charts | Recharts |
| Testing (mention only if asked) | Vitest, Playwright, axe-core |

## Do not say
- "DPDP compliant", even though `/trust` shows it: it is an untested legal claim.
- "Real KYC", "real OCR", "real WhatsApp" or "real payments".
- "Audio never leaves the device." Say: "processed by the browser's speech service; we never receive or store it."
- "Order in 10 minutes", "cuts acquisition cost" or any payback figure.
