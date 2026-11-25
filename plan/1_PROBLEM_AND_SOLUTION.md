# Accel Sathi — Problem and Solution (Full Detail)

**Airtel SYNC / YTL Hackathon 2026, Enterprise Track A, "Project Udyam Digital." Team Mighty Rabbits.**
**Companion file:** `2_SOLUTION_BUILT_AND_VALIDATED.md` (what exists in code today) and `3_PLANNED_NEXT.md` (what we build next). This file is the source of truth for the problem, the numbers, and the intended design — not for code facts.

---

## 1. The problem, stated precisely

Accel Business (Airtel's SMB connectivity arm) converts only **7.4% of leads into customers — 368 out of 5,000** in the funnel the case supplies. Three removable steps in the current, largely offline onboarding journey account for **32% of all drop-outs**:

| Leak | What happens today | Why it loses customers |
|---|---|---|
| **L1 — Visits** | A field agent must physically visit the business before anything can proceed | Scheduling friction, no-shows, owner unavailable, slow by construction |
| **L2 — Slow or complex quote** | Pricing requires a human to assemble a bundle and quote it back | Multi-day turnaround loses interest; price isn't transparent, so trust is low |
| **L3 — KYC paperwork** | Physical documents, manual cross-checks, no immediate feedback on errors | Owners abandon rather than make a second trip to fix a mismatch |

Two further leaks compound the above:

- **L4 — GSTIN gate**: many products are treated as requiring a GSTIN when they legally do not, screening out unregistered small businesses (kirana stores, micro-retail) who are a large share of the addressable segment.
- **L5 — No visibility, long wait**: once an order is placed, the business owner has no way to track installation status without calling support, and the real-world lead time runs up to roughly 17.6 days end to end.
- **L6 — Language fit**: the onboarding experience is not genuinely designed for Hindi- or Punjabi-first business owners, which matters directly for the Tier-2/3 and rural segments the case targets.

## 2. Who this is for — segments

| Segment | Profile |
|---|---|
| Micro-retail | Kirana stores, single-location, often no GSTIN, highest sensitivity to a visit requirement |
| Office | Small professional offices, single site, more likely GST-registered |
| Multi-site | Businesses operating more than one location, need bundled/consistent connections |
| Manufacturer | Higher connectivity and reliability needs, more complex bundle requirements |

## 3. The solution — design principle

**Explain, Decide, Remember only with consent.**

- **Explain** — an AI layer (Gemini, with a template fallback) narrates what's happening, in the user's language, in plain words. It never has write access to a price, an eligibility result, or a KYC outcome.
- **Decide** — a deterministic, versioned rules engine in plain TypeScript computes every eligibility check, every price, every KYC cross-check result. Every decision returns a named rule ID, a rule version, and a human-readable reason — never a bare true/false. Prices and eligibility come only from the catalogue and the rules, and every order and payment recomputes them.
- **Remember only with consent** — a visitor is a guest by default. An account is offered, never forced before checkout, and the journey up to a price needs none. If the visitor chooses to save something, we keep the minimum: phone and email encrypted at rest with a separate hash for lookup, and the GSTIN stored masked (first 2, nine bullets, last 4) plus a hash, never in full. Each stored purpose has a record in a consent ledger, and the visitor can export and delete their data. Documents are never stored as images; only the extracted fields are kept, and they expire after 30 days.

**Status, stated honestly.** This is the principle v2 builds to. The deployed `v1-demo-stable` still stores nothing about the person: state lives in the browser tab (`sessionStorage`) and in short-lived signed tokens (2-hour life). The database, the optional account, the consent ledger, and export and delete are built in the v2 phases (V1 data platform, V3 accounts and the Privacy Center) and are described here as the design, not as shipped features, until those tasks are marked done in `plan/v2/PROGRESS.md`.

This principle is the direct, defensible answer to the hardest objection a judge can raise: **how do you strip choices from a customer legally and explainably, without an opaque AI making the call.** The rules engine, not the model, makes every compliance-relevant decision, and every exclusion a user sees can be traced to a specific rule and its legal or policy basis (see section 6).

## 4. The journey, step by step

| Step | What the user does | Leak(s) addressed |
|---|---|---|
| S1 | Enters GSTIN, or explicitly chooses "I don't have one" — absence never blocks entry | L4 |
| S2 | Describes their business in free text or voice (English, Hindi, Punjabi); the AI advisor extracts a structured profile and proposes a bundle | L1, L6 |
| S3 | Reviews one price, with a line-by-line reason for every included and excluded item (the "Sathi receipt") | L2 |
| S4 | Completes KYC: document cross-checks return a specific, fixable reason on mismatch, never a bare rejection; consent and e-sign happen in-session | L3 |
| S5 | Tracks installation status without calling support | L5 |

A business owner can also skip the guided journey entirely and browse the catalogue directly (see `3_PLANNED_NEXT.md` for the GST-free quick-browse feature that extends this).

## 5. Impact targets (own this precisely — these are targets, not measured outcomes)

At the same marketing and sales budget, closing the three leaks is modelled to produce:

| Scenario | Additional customers | Total customers (vs. 368 baseline) | Lift |
|---|---|---|---|
| Conservative | +68 | 436 | +18% |
| Base case | +105 | 473 | +29% |
| Stretch | +212 | 580 | +58% |

State the conservative case first if pressed on the headline number — the argument holds even there, because fixing these leaks has no material marginal cost per activation saved, unlike a paid-acquisition lift.

## 6. Legal and compliance basis for every "choice-stripping" rule

| Rule | What it checks | Why it's the legally correct line |
|---|---|---|
| GSTIN not required | Is this specific product in the list that doesn't legally need a GSTIN | GST registration is only mandatory past the statutory turnover threshold or for certain inter-state/B2B taxable supplies; an unregistered small retailer buying a connection isn't acting illegally |
| GSTIN active | Is a supplied GSTIN currently active, not cancelled | A cancelled GSTIN can't support GST-linked invoicing for GST-required products — a billing-legality check, not an identity check |
| KYC document set | Four document types only: identity, address, business proof, signatory | DoT/TRAI subscriber-verification norms call for proof of identity and address, not a full document dossier |
| Name/ID mismatch | Routes to human review, never a silent auto-reject or auto-accept | Prevents binding a connection to the wrong legal entity |

This mapping is illustrative of general norms, not a legal opinion — say so if pressed for an exact provision number.

## 7. Competitive landscape, grounded in fact

Airtel already runs real digital B2B self-care platforms — **Enterprise Hub** and the **Thanks for Business** portal — which let an *already-onboarded* business manage connections, billing, and service requests; a new corporate connection still typically runs through an online request, a sales-rep consultation, KYC verification, and doorstep delivery. The difference to name explicitly: those are account-management and request-intake tools for a process a human still drives end to end — not a self-serve, AI-explained eligibility-and-pricing decision the business owner can finish alone.

There is also a real, recent regulatory signal worth knowing: in 2025 the Department of Telecommunications raised concerns about whether Aadhaar-based self-KYC was being followed scrupulously under an instant, delivery-led onboarding model Airtel had run with Blinkit, questioning whether a roughly ten-minute delivery window leaves enough time for proper digital KYC. The same period saw DoT scrap the bulk-SIM connection category (August 2023) for a business-connection framework requiring detailed end-user tracking. This is live evidence for why the human-review path on a name/ID mismatch is a considered design choice, not a missing feature — a competitor's instant-KYC shortcut is exactly what regulators are scrutinising right now.

## 8. USPs

1. The only layer in this journey that explains every exclusion with a named, versioned rule, not an opaque model output.
2. AI touches nearly every screen and cannot move a price or eligibility outcome on any of them.
3. The project can answer questions about itself — a judge can query the system's own evidence directly rather than trust a deck (read-only judge MCP server, `plan/MCP_SETUP.md`), re-check any signed price at `/verify`, and attack the checkout live at `/break-it`.
4. No accounts and no stored personal data, yet the journey survives a reload in the same tab (state lives in `sessionStorage`); closing the tab ends it.
5. Built for the network conditions the case is actually about: a light mobile-first page, and when the AI is slow or unavailable the screen falls back to a template answer instead of waiting. It is not offline-capable (no service worker).
6. Every simulated part is labelled on screen; nothing is quietly overstated.

## 9. Wording rules (claims guide — do not drift from these)

- Never say "zero audio leaves the device" for voice input — say "processed by the browser's speech service; we never receive or store it."
- Never claim a test-coverage percentage (for example "full coverage") — say "unit tested."
- Never call the registries "12 businesses" — 12 is the number of KYC specimens used for the demo; registries hold thousands of synthetic records.
- Never quote deck bundle prices as if they were live site output — quote only what the site computes, live, on screen.
- Call the 9.5/10 demo-readiness figure what it is: a self-assessment, not a measured result.
