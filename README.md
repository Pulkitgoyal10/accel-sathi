<div align="center">

# Accel Sathi · एक्सेल साथी

### One clear price, and an order you can track, for India's small businesses

**Mobile-first · Hindi-first · GSTIN optional**

[![Live site](https://img.shields.io/badge/▶_Open_the_live_site-E4002B?style=for-the-badge)](https://accel-sathi-pkwc.vercel.app)

![Next.js](https://img.shields.io/badge/Next.js-15-0F1A2E?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Postgres](https://img.shields.io/badge/Postgres-Neon-4169E1?logo=postgresql&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-Upstash-DC382D?logo=redis&logoColor=white)
![Languages](https://img.shields.io/badge/Languages-English_·_हिन्दी_·_ਪੰਜਾਬੀ-5B6475)

**https://accel-sathi-pkwc.vercel.app**

</div>

> [!IMPORTANT]
> Hackathon prototype for **Airtel SYNC | YTL Hackathon 2026**, Track A "Project Udyam Digital".
> All data is fictional. **Please do not type real personal or business details.**

<table>
  <tr>
    <th width="25%">Start</th>
    <th width="25%">In Hindi</th>
    <th width="25%">Ask Sathi</th>
    <th width="25%">WhatsApp-style</th>
  </tr>
  <tr valign="top">
    <td><img src="docs/v2/screens/V9/home.png" alt="Home page"></td>
    <td><img src="docs/v2/screens/V2b/07-top-hi.png" alt="Product list in Hindi"></td>
    <td><img src="docs/v2/screens/V6c/2-ask-answer-hi.png" alt="Ask Sathi answering in Hindi"></td>
    <td><img src="docs/v2/screens/V10/whatsapp-paid.png" alt="WhatsApp-style chat with a test payment"></td>
  </tr>
</table>

## The problem

In the case's 5,000 synthetic leads, 1,466 had no GSTIN. Only **2.0%** of them activated, against **9.6%** of leads with one. Drops cluster around field visits, confusing quotes and KYC paperwork. Source: [`src/data/aggregates.json`](src/data/aggregates.json).

## What you can do

| | Feature | What it does |
|:-:|---|---|
| 🏪 | **Start without a GSTIN** | 15 of the 25 products need no GST registration |
| 🧾 | **See one clear price** | Itemised, computed by rules, signed, and re-checkable at [`/verify`](https://accel-sathi-pkwc.vercel.app/verify) |
| 💬 | **Ask Sathi** | Shop questions by text or voice, in three languages |
| 🛒 | **Browse and order** | Product pages, 3D views, cart and test-mode payment |
| 🪪 | **Complete KYC** | Document checks with a human-review path *(simulated)* |
| 🚚 | **Track installation** | Milestone tracker *(simulated clock)* |
| 🔒 | **Control your data** | Consent records, export and delete |
| 🛡️ | **Try to break it** | Live attack demos at [`/break-it`](https://accel-sathi-pkwc.vercel.app/break-it) |

## Try it in 2 minutes

1. Open the **[live site](https://accel-sathi-pkwc.vercel.app)** on your phone.
2. Choose Hindi, Punjabi or English.
3. Get a price without a GSTIN.
4. Tap **Verify this price**.
5. Visit **[Impact](https://accel-sathi-pkwc.vercel.app/impact)** and **[Trust](https://accel-sathi-pkwc.vercel.app/trust)**.

## The principle: Explain, Decide, Remember only with consent

```mermaid
flowchart LR
    U["User<br/>text or voice"] --> E["<b>Explain</b><br/>AI turns words into<br/>checked, structured data"]
    E --> D["<b>Decide</b><br/>Pure TypeScript rules<br/>set price and eligibility"]
    D --> R["<b>Remember</b><br/>Stored only with<br/>recorded consent"]
```

- **The AI never sets a price, eligibility or KYC outcome.** If it fails, template replies take over.
- **Same input, same output.** Each decision carries rule IDs and a plain-language reason.
- **Guest by default.** Contact details are encrypted, GSTIN is masked and document images are not stored.

## Real and simulated

| ✅ Real | 🧪 Simulated |
|---|---|
| Pricing and eligibility rules | Government registries and DigiLocker |
| GSTIN checksum and typo suggestion | Payments and UPI autopay (no money moves) |
| Signed quotes and verification | OTP delivery, e-sign and WhatsApp |
| Accounts, consent records, export and delete | Installation tracker clock |
| Rate limits, input validation, PII scrubbing | Demo data in the database |

## Architecture

```mermaid
flowchart TB
    B["Browser"] --> N["Next.js on Vercel"]
    N --> RULES["src/domain<br/>decision rules"]
    N --> AI["Gemini<br/>explains only"]
    N --> PG[("Postgres<br/>accounts, orders, consent")]
    N --> MG[("MongoDB<br/>content, extracted fields")]
    N --> RD[("Redis<br/>cache and limits")]
```

| Folder | Contents |
|---|---|
| `src/domain/` | Decision rules: pure TypeScript with no I/O |
| `src/app/` | Pages and API routes |
| `src/server/` | Database, AI, tokens and security |
| `src/components/` | User interface |
| `tests/`, `e2e/` | Unit, security and browser tests |
| `docs/` | Security, privacy and demo notes |

## Run it locally

Needs Node.js 20+, a Postgres (Neon) database and a MongoDB database.

```powershell
git clone https://github.com/Pulkitgoyal10/accel-sathi.git
```
```powershell
cd accel-sathi; npm.cmd install; Copy-Item .env.example .env.local
```

Fill in `.env.local` using [`plan/v2/SETUP_ACCOUNTS.md`](plan/v2/SETUP_ACCOUNTS.md), then:

```powershell
npm.cmd run db:migrate; npm.cmd run db:seed; npm.cmd run dev
```

Open http://localhost:3000.

## Quality checks

```powershell
npm.cmd run typecheck; npm.cmd run lint; npm.cmd test; npm.cmd run build; npm.cmd run check:secrets
```
```powershell
npx.cmd playwright test --project="Mobile-390x844"
```

Last local run (3 December 2026): **1,431 unit tests** and **92 mobile browser tests** passed.

**Known gaps:** not yet tested on a real Android phone; Hindi and Punjabi wording awaits [human review](docs/I18N_REVIEW.md); scheduled background jobs are not set up on the live site.

## More reading

[Architecture](docs/ARCHITECTURE.md) · [Security](docs/SECURITY.md) · [Privacy note](docs/PRIVACY_NOTE.md) · [Demo personas](docs/v2/DEMO_PERSONAS.md) · [Image credits](docs/ASSET_CREDITS.md) · [Deploy guide](docs/DEPLOY.md)

---

<div align="center">

Built for the **Airtel SYNC | YTL Hackathon 2026**. All application code is original; none is copied from GPL projects.<br/>
MIT License. All demonstration data is synthetic.

</div>
