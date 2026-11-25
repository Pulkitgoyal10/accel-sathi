# Accel Sathi — Build Plan 3 (Round 3: from "secure order app" to a customer experience)

**Status: v2, decisions made 2026-11-25 (§11): Recommended cut, Inside mode, R-final first, city fix approved.** Not yet the active queue. `plan/BUILD_PLAN_2.md` stays active until its R-final is ticked and merged; then the human points `/next-task` at this file.

**Sources:** the human's feedback (2026-11-25); a code read of `src/app/journey/page.tsx`, `src/components/journey/*`, `src/components/AppShell.tsx`, `src/app/page.tsx`, `src/domain/*`, `src/server/{tokens,data}.ts`, `src/app/api/{order,tracker,advisor}`, `src/middleware.ts`; and a walk of the local production build at 375 × 812. Every figure below is quoted from the code or `docs/`. Hour estimates are guesses and are labelled as such.

---

## 0. Summary in five lines

1. **Fix first:** the phone's Back button leaves the journey, and going back loses answers. (§1, task E1)
2. **Two faces, one engine:** customers get a clean journey. Everything built for judges moves behind one "How Sathi works" link (Inside mode). Nothing is deleted. (E2)
3. **Make it feel alive without slowing cheap phones:** depth from CSS 3D and `framer-motion`, which is installed but unused. A "Sathi" guide character, a 3D bundle box that fills as the price builds, a document-scan moment, an order celebration and a moving engineer van. (E3–E8)
4. **Backend the customer can feel, still storing nothing about people:** a tracking link that works on any phone for 72 h, a receipt image to share on WhatsApp, "continue on another phone", and "Ask Sathi". (B1–B4)
5. **Cut line:** the floor is about 15 h (estimate). The recommended set is about 23 h, and the full set about 28 h. (§5)

---

## 1. Findings (what is wrong today, with evidence)

### 1.1 Navigation (the human's point 1)
| # | Finding | Evidence |
|---|---|---|
| N1 | Phone/browser **Back on S2 leaves `/journey` and lands on `/`**. | Verified in the browser at 375 × 812. The step lives only in React state (`journey/page.tsx` `currentStep`) and sessionStorage, never in the URL or history. |
| N2 | **Going back to S2 resets the answers** to fixed defaults. | `journey/page.tsx:160–167` passes hard-coded `initialAnswers` (`employeeCount: 2`, `numSites: 1`, `needsCategories: ["connectivity"]`, …) instead of what was chosen. The S2 answers are never saved in journey state. |
| N3 | **S3 choices are lost on back** (add-ons, pay yearly, spread setup fee). | `Step3Quote` gets only `initialResult`; `quoteSelection` is saved but never passed back in. |
| N4 | There is no back control in the header. The stepper is not tappable. S1 has no back. The bottom "Back" buttons sit below long pages. | `AppShell.tsx`, `Stepper.tsx`, the step components. |
| N5 | S5 offers "Back to KYC" **after an order is placed**. That invites a second order for the same intent. | `Step5Tracker.tsx:622`. |
| N6 | Closing the tab and coming back gives no "continue where you left off". The state survives in sessionStorage, but the landing page doesn't offer it. | `page.tsx`. |
| N7 | `src/domain/flow.ts` (a channel-agnostic state machine) exists but **nothing in `src/` imports it**. The web journey has no pure rule for "which step may this state open?". | `grep "domain/flow" src` returns only the file itself. |

### 1.2 Customer-facing clutter (the human's point 2)
What a shop owner sees today that only helps a developer or a judge:

| Where | Item | Who it is for |
|---|---|---|
| Landing | Hackathon badge, funnel stats (368 / 5,000), leak cards, five "prototype" cards | Judges |
| Header nav | Console, Impact, Trust, WhatsApp skin | Judges/ops |
| Footer | "Prototype QR" | Judges |
| S1 | The "No GSTIN? You are not blocked!" screen: one extra tap | Nobody (the message can sit on S1 itself) |
| S2 | Six numbered questions on one long page | Over-asks: spend and current provider are optional |
| S3 | `Decision trace: 379373da`, "Auto-added **(R_DEP)**", "Template" tag, held-back list with rule IDs, "Try to break it" link, **two** CTAs, "(Step 4)" inside the CTA text | Judges |
| S4 | Picker of 12 test applicants (K01–K12) | Demo operator |
| S5 | "Simulate demo speed (days → seconds)" | Demo operator |
| Hindi/Punjabi | English sentences inside translated screens (S4 GST note, WhatsApp bubble text) | Bug |

**Rule we must keep:** the demo banner and the "Simulated" tags are required by AGENTS.md. They can become slimmer, but they stay visible.

### 1.3 No delight (the human's point 3)
- `framer-motion` is in `package.json`, but nothing in `src/` imports it.
- Every step is the same pattern: card, form, button. There are no transitions and no reward after ordering. The tracker is a text list. The only motion is a CSS `animate-fade-in` and spinners.

### 1.4 Backend (the human's point 4)
The backend is real but invisible to a customer: signed quote/consent/order tokens (`jose`, 2 h / 2 h / 72 h), price recomputed on the server (`quoteIntegrity.ts`), Gemini behind a PII scrubber and explanation guard, Upstash rate limit + idempotency + live feed, `/api/verify`, `/api/tracker`. It stores nothing about people **on purpose** (AGENTS.md "Forget"), and that is a strength with judges.

Three gaps a customer would actually notice:
- **G1 No way back to my order.** The order token lives 72 h, and `GET /api/tracker?token=` already rebuilds the timeline from it. But the UI only reads sessionStorage, so a new tab or another phone loses the order.
- **G2 Nothing to keep or share.** No receipt to save or send to a partner or accountant.
- **G3 Customers without a GSTIN get the wrong city tier.** Without a GSTIN the advisor uses `cityTier ?? 2` (`api/advisor/route.ts:86`), and S2 never asks for the city. **P03 Biz Fibre 1G is available in tier-1 cities only** (catalogue `availableCityTiers: [1]`). So a shop in Mumbai without a GSTIN is never offered it. `src/server/data.ts` already maps 22 cities (8 tier-1) through `getCityTier()`.

### 1.5 Constraints found in code that shape the design
- **CSP** (`middleware.ts`): `script-src 'self' 'nonce-…' 'strict-dynamic'`, `style-src 'self' 'unsafe-inline'`, `connect-src 'self'`, `img-src 'self' data: blob:`. So framer-motion's inline styles, dynamic-import chunks, blob receipt images and same-origin fetches are all fine. Any third-party script, font or image host is blocked, and should be.
- **Permissions-Policy:** `camera=()` (a real camera scan is impossible, so the scan stays a simulation), `microphone=(self)` (voice already allowed).
- **Voice input already exists on S2** (`Step2Advisor.tsx`, Web Speech, privacy notice, `domain/voice.ts`). Round 3 promotes it; it doesn't rebuild it.
- **Read-aloud already exists on S3** (`ReadAloud.tsx`).
- **`next/og` is already used** (`opengraph-image.tsx`), so a receipt image needs no new dependency.
- **`qrcode` is already installed** (used by `VerifyPriceLink`).
- **Demo flag already exists:** `?demo=1` → `sessionStorage accel_sathi_demo_active` (`DemoMenu.tsx`). Inside mode extends it rather than adding a second mechanism.

---

## 2. Design principles for Round 3

1. **Design for one person:** a shop owner, 35–55, on a mid-range Android phone with patchy 4G, more at ease in Hindi or Punjabi, with five spare minutes between customers. Each step answers one question: *what do I tap now?*
2. **Two faces, one engine.** Customer mode is the default. Inside mode is a **display** switch only, not a security boundary (all APIs stay public and identical). Judges get one link, "How Sathi works", plus `?inside=1`.
3. **Delight that pays for itself.** Every animation must explain something: the box fills because Sathi adds products, the price counts because add-ons change it, the van moves because the order moves. No decorative motion.
4. **Depth from CSS 3D and framer-motion, not WebGL.** Use `perspective`, `transform-style: preserve-3d`, layered shadows and tilt. No Three.js in the journey (§7).
5. **Every effect degrades:** `prefers-reduced-motion`, `navigator.connection.saveData`, or `navigator.deviceMemory < 4` → static version, same information.
6. **Stateless backend only:** signed tokens, deterministic recomputation, files generated on request. No new stored personal data, no accounts, no third-party scripts.
7. **AGENTS.md wins** over anything here: masking, Simulated tags, banner, no invented numbers, en/hi/pa with `docs/I18N_REVIEW.md`, 44 px targets, dvh, safe areas.

---

## 3. The target journey (what it should feel like)

The structure stays at five steps, so domain code, APIs and most tests are untouched. The *content* of the steps is rebalanced.

| Step (new label) | Today | Round 3 | Customer feeling |
|---|---|---|---|
| **Landing** | Badge, stats, five prototype cards | Sathi guide + a 3D bundle box hero, one promise, three benefit chips (No GST needed · One clear price · Track your install), **Start in 1 minute**, "Browse without GST". A **"Continue your order (step N)"** card if a journey is in progress. | "This is for me, and it's quick." |
| **1 · Your shop** | GSTIN form, then a "not blocked" screen | **Picture tiles** for shop type (the six S2 types today: micro, prof, multi, mfg, restaurant, other), staff tiles, sites tiles, **city tiles** (22 cities + Other) **or** an "Auto-fill with GSTIN" chip that flips into the verified trade-name card. | "It already gets my shop." |
| **2 · What you need** | Six numbered questions | **Need tiles** (connectivity, mobile, calling, CCTV, cloud, IoT) that light up, plus a **big "Tell Sathi" mic** (voice already exists). Current provider and spend fold into "More details (optional)". | "I just tap or talk." |
| **3 · Your price** | Long receipt, held-back list, two CTAs | **Bundle builder:** products drop into a 3D box one by one, the total counts up, next to the existing "typical for your segment" figure (from `aggregates.json` `segmentTable[].avgMonthlyBundleInr`, for example ₹6,796 for Professional offices). Add-on tiles fly in and out of the box. The receipt **flips** to "Why this price". Listen button. "Ask Sathi" chips. **One** sticky CTA. | "I can see exactly what I'm paying for." |
| **4 · Documents** | Applicant picker, rule table | Consent as a short card. "Use sample documents" (one tap). A **scan frame** sweeps each document, and its pill (Valid / Incomplete / Needs confirmation / Failed / Human review) pops in, in the order the rules return them. DigiLocker and e-sign as bottom sheets. All tagged Simulated. | "Paperwork done in a minute." |
| **5 · Pay & track** | UPI form, then a text timeline | UPI autopay card (Simulated), then a **full-screen "Order placed" moment** (one confetti burst + haptic tick), then an **illustrated route**: shop → documents → engineer visit → line live, with the van at the current stage. Actions: **Save receipt** (image), **Share on WhatsApp**, **Add to calendar**, **Track on any phone** (QR/link, 72 h). | "It's happening, and I can show my partner." |

**Navigation everywhere:**
- Header back arrow.
- Completed stepper steps are tappable.
- Phone Back goes to the previous step.
- Slide direction follows forward/back.
- After an order, Back never leads to re-ordering.

**Sathi guide:** a small round avatar in brand red with a speech bubble. It sits at the top of each step. It hosts the step's one-line prompt and, on S3, the AI explanation (typed out, with Listen). It gives the product its personality ("Sathi" means companion) at near-zero cost.

---

## 4. Task queue

Rules are the same as BUILD_PLAN_2:
- one task per session, on a branch `task/<ID>-<name>` from `main`;
- run CHECKS (`typecheck`, `lint`, `test`, `build`, `check:secrets`) and the task's DoD;
- tick the box, then commit `Complete <ID>: <name>`. Red means commit `WIP <ID>: …` and stop.
- Never `.only` or delete a test. List each changed expectation as `old → new`.
- For tasks marked **PLAN FIRST**, show the plan and wait for "go".

| ID | Task | Tier | Depends on | Est. (guess) | Status |
|---|---|---|---|---|---|
| E1 | Real navigation: URL steps, phone Back, header back, tappable stepper, keep answers, resume card | MUST | — | 2.5 h | [ ] |
| E2 | Customer mode vs Inside mode: declutter nav, landing links, S3/S4/S5 dev details, i18n leaks | MUST | E1 | 2 h | [ ] |
| E3 | Motion kit + Sathi guide (framer-motion LazyMotion, CSS 3D utilities, fallbacks, budget) | MUST | E1 | 2 h | [ ] |
| E5 | S3 bundle builder: 3D box, count-up, flip receipt, add-on fly-in, single CTA | MUST | E2, E3 | 2.5 h | [ ] |
| E7 | S5 pay → order moment → illustrated route tracker | MUST | E3 | 2.5 h | [ ] |
| B2 | Receipt image (`next/og`) + Web Share / download + WhatsApp text share | MUST | E5 | 1.5 h | [ ] |
| E-final | Re-verify, budgets, screenshots, demo script, status docs | MUST (last) | all built | 2 h | [ ] |
| E4 | S1 "Your shop" + S2 "What you need" tiles, city picker (fixes G3), voice-first | SHOULD | E2, E3 | 3 h | [ ] |
| B1 | Track on any phone: `/track/[token]` from the 72 h order token + QR | SHOULD | E7 | 1.5 h | [ ] |
| E6 | S4 scan moment + sample-documents default + bottom sheets | SHOULD | E2, E3 | 2 h | [ ] |
| E8 | Customer landing: 3D hero, benefits, resume card, stats moved to Inside | SHOULD | E2, E3 | 1.5 h | [ ] |
| B3 | Continue on another phone: signed resume token + QR | COULD | E1, E4 | 1.5 h | [ ] |
| B4 | "Ask Sathi" chips on S3 (explain only, guarded) | COULD | E5 | 1.5 h | [ ] |
| B5 | Installable app: static-asset service worker + offline page | COULD | E-final green | 1.5 h | [ ] |

**Run order (Recommended cut, chosen):** E1 → E2 → E3 → E5 → E7 → B2 → E4 → B1 → E6 → E8 → E-final. B3, B4 and B5 are out of scope for this round unless the human adds them; if added, B3 and B4 go before E-final and B5 only after a green E-final.

**Why this order:**
- **E1** is a bug every user hits.
- **E2** removes clutter *before* polish, so we don't animate things we will delete.
- **E3** is the shared toolkit, built once.
- **E5 and E7** are the two moments people remember: watching the price build, and the order going live.
- **B2** gives the customer something to keep.
- **E4** comes after them because it has the most copy and translation work. It also fixes a real decision gap (G3), so it heads the SHOULD tier.

---

## 5. Cut lines (pick one with the human)

| Plan | Tasks | Est. (guess) | What the demo gets |
|---|---|---|---|
| **Floor** | E1, E2, E3, E5, E7, B2, E-final | ~15 h | Working Back, a clean customer view, the 3D price moment, the order moment, a shareable receipt |
| **Recommended ✅ CHOSEN 2026-11-25** | Floor + E4, B1, E6, E8 | ~23.5 h | A fully re-imagined journey: tiles + voice-first, city-correct quotes, scan moment, new landing, track on any phone |
| **Full** | Recommended + B3, B4, B5 | ~28 h | Plus continue on another phone, Ask Sathi, installable app |

If time runs short in the middle of a task, stop at the last green step. A half-built animation is cut, not shipped.

---

## 6. Task details

### E1 — Real navigation (MUST, ~2.5 h) — PLAN FIRST
**Customer story:** "When I press Back, I go one step back and my answers are still there."

**Domain (pure, tested):** new `src/domain/journeyNav.ts`:
- `type JourneyStep = 1|2|3|4|5`
- `furthestAllowedStep(state)`: 1 always; 2 after S1 is done (GSTIN confirmed or skipped); 3 needs an advisor result; 4 needs a quote selection; 5 needs a KYC summary.
- `resolveStep(requested, state)`: returns the requested step if allowed, otherwise the furthest allowed one.
- `isOrderLocked(state)`: true once an order ID exists. Steps 1–4 then open read-only, with a "Start a new order" action.
- Leave `flow.ts` alone. It belongs to the WhatsApp/MCP story; note it in the report.

**UI:**
- `journey/page.tsx`: the step comes from `useSearchParams().get("step")`. Moving forward uses `router.push("/journey?step=N", { scroll: false })` and back uses `router.back()`. On mount and on every `popstate`, run `resolveStep`. A deep link to `?step=4` with no data lands on the furthest allowed step via `router.replace`.
- Save **S2 answers** (`AdvisorAnswers`) and **S3 choices** (add-ons, yearly, spread fee) in `SavedJourneyState` and pass them back in. Delete the hard-coded `initialAnswers`.
- Header (journey only): a 44 px back arrow at the left of the logo row. S1 goes to `/`; S2–S5 go to the previous step. Plus an overflow "Start over" (clears journey keys after a confirm sheet).
- `Stepper`: completed steps become `<button>`s with `aria-label="Go back to <step>"`. Future steps are not buttons. Remove `role="region" tabIndex={0}` from the `<nav>`.
- S5: remove "Back to KYC" once an order exists. Show "Start a new order" instead.
- Landing: if journey state exists, show a "Continue your order — step N of 5" card above the hero (this card is reused by E8).

**Tests:**
- unit `tests/domain/journeyNav.test.ts`: every step × state combination, and the order lock;
- E2E `e2e/navigation.spec.ts`: S1 skip → S2 change answers → S3 → `page.goBack()` twice → S2 answers unchanged; `goForward()` works; `/journey?step=4` on a fresh context lands on S1; after an order, `goBack()` never shows an enabled "Place order".

**Update** `addons.spec.ts`, `hindi-path.spec.ts` and `quality-gate.spec.ts` where they rely on the URL staying `/journey`.

**Risks:** `useSearchParams` needs a `<Suspense>` boundary in the App Router (the build fails otherwise). Double `pushState` in React strict mode: guard with a ref.

### E2 — Customer mode vs Inside mode (MUST, ~2 h)
**Customer story:** "I only see what helps me buy." **Judge story:** "One link shows me everything under the hood."
- `src/lib/insideMode.ts`: `useInsideMode()` reads `?inside=1` or `?demo=1` (existing), and the sessionStorage key `accel_sathi_demo_active` (existing). Display only; never used by an API.
- **New `/inside` hub:** cards for Impact, Trust, Console, Break-it, API docs, WhatsApp skin, Prototype QR, Verify. The text reuses the landing's current prototype-card copy. Footer link "How Sathi works (for reviewers)". Header nav in Customer mode: Start · Browse · Help · language.
- **Shown only in Inside mode:**
  - S3: decision trace, rule IDs, "Template/AI" source tag, the held-back list with rule codes, the "Try to break it" link;
  - S4: the K01–K12 picker;
  - S5: the demo-speed button.
- **Reworded for Customer mode:**
  - "Auto-added (R_DEP)" → "Added because backup needs a wired line";
  - held-back list → one collapsed line, "4 more products need GST registration". The count comes from the result, never typed in;
  - the CTA loses "(Step 4)";
  - S3 keeps one CTA (the sticky one on mobile, in-flow on desktop).
- **S1:** remove the "not blocked" screen. "I don't have a GSTIN" goes straight to S2, and the reassurance ("15 of 25 products need no GSTIN", computed today) sits under the button.
- **Banner:** keep the exact AGENTS.md text, in one slim line (12–13 px, 2 lines max at 360 px). Keep `Pill variant="simulated"` but make it compact.
- **i18n leaks:** move the English sentences found on hi/pa screens into `src/i18n/*.json` and list them in `docs/I18N_REVIEW.md`.

**Tests:**
- E2E `e2e/modes.spec.ts`: in Customer mode, S3–S5 contain no `/\bR_[A-Z]+\b|Decision trace|K0\d|K1[0-2]|Prototype/`; with `?inside=1` they do;
- the `break-it`, `verify` and `browse` specs stay green;
- i18n parity test green.

**Risk:** judges lose a proof point they liked. Mitigation: the demo script opens `/journey?inside=1` for the technical half.

### E3 — Motion kit + Sathi guide (MUST, ~2 h)
**Folder:** `src/components/motion/`:
- `MotionRoot`: `LazyMotion features={domAnimation} strict` in `layout.tsx`, so components use `m.*`, not `motion.*`. The motion.dev docs describe this as the small-bundle setup; **measure the real gzipped size** and report it.
- `useCalm()`: true if `prefers-reduced-motion`, `saveData`, or `deviceMemory < 4`. Every component below renders static when calm.
- `StepTransition`: slides x ±24 px + fade, 250 ms, direction from E1 (forward/back). `AnimatePresence mode="wait"`.
- `Depth`: a CSS utility layer in `globals.css`: `.depth-1/2/3` (three shadow levels), `.press` (translateY 2 px + shadow shrink on `:active`), `.persp` (`perspective: 900px`), `.p3d` (`transform-style: preserve-3d`).
- `TiltCard`: pointer tilt, max 8°, spring back. Uses Android `deviceorientation` only if available **without** a permission prompt (no iOS prompt). Off when calm.
- `FlipCard`: front/back with `backface-visibility: hidden`, keyboard operable (Enter/Space), `aria-pressed`, both faces in the accessibility tree via `aria-hidden` toggling.
- `CountUp`: ₹ with `Intl.NumberFormat("en-IN")`, 400 ms. The final value is always the real one in the DOM, with `aria-live="polite"`.
- `Pop`: scale 0.6 → 1 with a check tick, for pills and steps.
- `Confetti`: about 40 lines, own canvas code, one burst, 1.2 s, colours from the theme. Never when calm.
- `SathiGuide`: an inline-SVG avatar (brand-red circle, simple face, "स" mark) + a speech bubble. Props: `text`, `typing?` (typed effect off when calm), optional `<ReadAloud>`.
- Tokens: easing `cubic-bezier(.2,.8,.2,1)`, durations 150/250/400 ms; only the Sathi theme colours.

**Tests:** unit tests that each component renders its final state when calm (mock `matchMedia`), that FlipCard is keyboard operable, and that CountUp's final text equals the value. Record the bundle size delta for `/journey` from the `next build` output.

**Budget gate:** if `/journey` First Load JS grows more than 60 KB gzipped, swap `domAnimation` for CSS-only transitions in `StepTransition` and keep framer-motion only where needed.

### E5 — S3 bundle builder (MUST, ~2.5 h) — PLAN FIRST
**Customer story:** "I watch Sathi pack my box and see what each thing costs."
- `BundleBox` (new, `src/components/journey/BundleBox.tsx`): a CSS 3D open box (front, back, left, right and bottom faces; ink sides, red rim, Sathi logo on the front). Above it, item tiles (lucide icon by `category` + short name + ₹/mo) drop in with a stagger of 120 ms, in bundle order. The box sits in a `TiltCard`.
  - At 360 px the box is at most 180 px tall, so the price stays above the fold.
- Under the box:
  - `CountUp` total ("per month, excl. GST", as today);
  - the "typical for your segment" chip, reusing the current `segmentRow.avgMonthlyBundleInr` logic in `Step3Quote.tsx:223` (no new number, shown only when the segment row exists);
  - setup fee and term as today.
- **Add-ons:** toggling re-runs the quote exactly as today. On a successful response, the new tile flies into the box (or out), and the total counts from the old to the new value. A dependency auto-add (R_DEP) shows its own tile with "Added because …" (E2 wording).
- `FlipCard` receipt:
  - front: items, quantities, total, Listen, Verify-this-price link/QR (existing `VerifyPriceLink`);
  - back: "Why this price": for each item, the plain-language reason from the existing `reasons` (rule IDs only in Inside mode).
- `SathiGuide` at the top carries the explanation text (AI or template, unchanged source).
- **One CTA:** "Continue to documents". A secondary text button: "Change my needs" (E1 back).
- **Must not change:** the price source, the quote token, `/api/quote` calls, add-on disclosure (setup fee and term shown *before* the tap, from the last commit).

**Tests:**
- update `tests/components/Step3Quote.test.tsx` and `e2e/addons.spec.ts` (list every `old → new`);
- new: with calm on, all tiles and the final total render immediately;
- the total in the DOM always equals the API total;
- screenshots en/hi at 375 px.

**Risks:** layout shift from the box (reserve its height); long Hindi product names (clamp to 2 lines and test with the hi strings).

### E7 — S5 pay → order moment → route tracker (MUST, ~2.5 h)
**Customer story:** "I see my order go live and know when the engineer comes."
- **Pay card:** keep the existing Simulated UPI mandate fields and copy. Visual polish only (depth, single CTA "Authorise ₹X/month autopay (Simulated)").
- **Order moment:** a full-width card that scales in. `Confetti` once (not when calm), `navigator.vibrate?.(30)` once, the order ID with Copy, and the masked summary (existing).
- **Route tracker** (`RouteTracker.tsx`, inline SVG):
  - a curved road through four stops from `computeTrackerTimeline()` (`order_placed`, `docs_verified`, `install_booked`, `line_live`), with dates from the timeline;
  - a van icon at the current stage, moving with `m.g` when the stage changes;
  - the Simulated WhatsApp bubbles stay, attached to their stop;
  - a vertical list fallback when calm and for screen readers (`<ol>` with the same content).
- **Actions row** (44 px each):
  - **Save receipt** (B2);
  - **Share on WhatsApp**: `https://wa.me/?text=` with order ID, monthly total and "track: <B1 link>". No names, no GSTIN. Opens WhatsApp; no script;
  - **Add to calendar**: a client-side `.ics` for the engineer-visit date (`install_booked`), built by pure `src/lib/ics.ts`. Event title "Engineer visit (Simulated demo)";
  - **Track on any phone** (B1, hidden until B1 ships).
- The demo-speed button moves to Inside mode. "Back to KYC" is removed (E1).

**Tests:**
- unit `tests/lib/ics.test.ts`: dates from `DEMO_TODAY`, valid line folding, no PII fields;
- E2E: an order shows the order ID and four stops; with `reducedMotion: "reduce"` no `<canvas>` is created; the wa.me URL contains no trade name or GSTIN pattern.

### B2 — Receipt image + share (MUST, ~1.5 h)
**Customer story:** "I send the receipt to my partner on WhatsApp."
- `GET /api/receipt?t=<quoteToken|orderToken>` (Node runtime):
  - verify the token (`verifyReceiptToken` exists);
  - recompute with the same code path as `/api/verify`;
  - render a 1080 × 1350 PNG with `ImageResponse` (`next/og`, already used). Content: Accel Sathi mark, items, total, setup fee, term, rule reasons in plain words, a QR to `/verify#t=…`, and the footer "Demo with synthetic data · Simulated".
  - Order tokens add the order ID. **No trade name, no GSTIN** (the tokens carry none by design).
- Rate-limited (`checkRateLimit`, the `writes` bucket that `/api/tracker` uses; the buckets are `lookups | ai | writes | feed`). `Cache-Control: no-store`. Zod-validated query. Same error shape as other routes.
- **Client:** `navigator.share({ files: [png] })` where `navigator.canShare` allows files (Android Chrome), otherwise an `<a download>` from a blob URL (CSP allows `blob:`).
- **Fonts:** load Inter / Noto Devanagari / Noto Gurmukhi from local files for `ImageResponse` (no remote fonts). Check the Hindi rendering; if Devanagari shaping is wrong in Satori, render the receipt in English with a note, and say so in the report.

**Tests:** forged token → 401; expired → 401; valid → 200 `image/png`; the response never contains a GSTIN pattern; `check:secrets` clean.

### E4 — S1 "Your shop" + S2 "What you need" (SHOULD, ~3 h) — PLAN FIRST
**Customer story:** "I tap pictures or just say it, in my language."

**S1 "Your shop":**
- six shop-type tiles (the existing IDs `micro, prof, multi, mfg, restaurant, other`, with lucide icons in `TiltCard`s);
- staff tiles (the existing ranges);
- site tiles (the existing ones);
- **"Where is your shop?"**: the 22 cities from `src/server/data.ts` as a searchable list + "Other city". Tier from `getCityTier()`, done on the server: send `city`, never a tier the client chose;
- "Have a GSTIN? Auto-fill" chip → the existing lookup inline → flips into the verified trade-name card (masked). If the GSTIN gives a city, the city tiles lock to it.

**S2 "What you need":**
- a big "Tell Sathi" mic (the existing voice code, moved up and enlarged);
- need tiles (`connectivity, mobile, calling, cctv, cloud, iot`) with a light-up animation;
- "More details (optional)" folds current provider and spend.

**Fixing G3:**
- the advisor request includes `city` when known;
- today `getCityTier()` is called only in `api/lookup/gstin`. The lookup returns the tier to the browser, and the browser passes it back to `api/advisor`, which trusts `effectiveAnswers.cityTier` (line 86). **Derive the tier on the server from `city` in `api/advisor` (and `api/quote` if it takes a profile), and ignore any client-sent tier.** This fixes G3 and closes a small trust gap: a client could claim tier 1 today. It changes eligibility only, never the price (the price is still recomputed from the signed quote). The city list must come from a server module or a static export generated from it, never typed twice;
- tests: a no-GSTIN micro business in Mumbai now gets P03 as eligible (R_TIER passes); in Ludhiana it doesn't. Both cases go through `buildBundle` with no product IDs hard-coded in the rule;
- the quote token already carries `cityTier`, so `/api/verify` and `/api/order` recompute correctly.

**Same payload otherwise:** `AdvisorAnswers` is unchanged apart from `city`. Zod schemas updated (`schemas.ts:27` already has `city`).

**i18n:** every new label is in en/hi/pa and in `I18N_REVIEW.md`. City names stay in English plus a Devanagari/Gurmukhi transliteration, flagged for human review.

**Tests:** advisor contract tests; `voice.spec.ts`, `hindi-path.spec.ts` and `browse.spec.ts` updated; a domain test for the tier via city.

### B1 — Track on any phone (SHOULD, ~1.5 h)
**Customer story:** "I closed the tab, or I'm on my son's phone, and I can still see my order."
- `/track/[token]`: a server component that verifies the order token (72 h, `verifyOrderToken`) and renders the E7 `RouteTracker` from `computeTrackerTimeline()` (the same code as `/api/tracker`). Invalid or expired → a friendly page: "This link has expired (links last 72 hours). Your order reference is on your receipt."
- The token sits in the path; set `Referrer-Policy: no-referrer` on this route so it never leaks to other sites, plus `noindex` (`robots`) and `Cache-Control: no-store`.
- S5 shows a QR + "Copy tracking link", and the WhatsApp share text includes it. The screen says plainly: "Anyone with this link can see the order status (no names or GSTIN) for 72 hours."
- Rate-limited like `/api/tracker`.

**Tests:** valid / forged / expired; the page HTML contains no GSTIN pattern or trade name; `noindex` present.

### E6 — S4 scan moment (SHOULD, ~2 h)
**Customer story:** "My papers get checked in front of me, and I know what to fix."
- Customer mode: one button, "Use sample documents (demo)". It picks today's default applicant (`K03` with a GSTIN, `K01` without). The K01–K12 picker stays in Inside mode.
- For each document (GST certificate, Udyam, address proof, signatory ID): the thumbnail sits in a frame with a scan-line sweep (CSS, 700 ms), then its pill `Pop`s in. The order follows the rule results; the timing is cosmetic and labelled "Simulated scan".
- The fix-it text stays as today (`Fix:` in plain words). Failed or Incomplete documents get a "What to do" bottom sheet.
- DigiLocker and Aadhaar e-sign become bottom sheets (Radix Dialog, already installed), tagged Simulated.
- Consent stays a separate explicit step with checkboxes (DPDP). No pre-ticked boxes.

**Tests:** the KYC E2E outcomes are unchanged (K07 human review, K01 cancelled, K03 valid); when calm all pills show at once; the masks are unchanged (`37•••••••••L1ZS` style, signatory last 4).

### E8 — Customer landing (SHOULD, ~1.5 h)
- **Hero:** `SathiGuide` saying "Namaste! Let's set up your shop's internet and phones in 5 minutes", next to a `BundleBox` in idle mode (tiles floating, tilt). Under it: headline, one sub-line, **Start**, "Browse without GST", and three benefit chips.
- The resume card from E1, if state exists.
- **"How it works"**: the five steps as a horizontal strip with the time targets already in `Stepper.tsx` (labelled as targets).
- **Moved to `/impact` or `/inside`:** the hackathon badge, funnel stats and leak cards. The footer keeps the banner text and the "How Sathi works" link.
- **Lighthouse home ≥ 0.90.** The hero box must not be the LCP element; the headline is.

### B3 — Continue on another phone (COULD, ~1.5 h)
- `POST /api/resume`: signs `{ v:1, step, answers (enums and integers only), city, quoteToken? }`. **No GSTIN, no trade name, no free text, 24 h expiry.** Zod `.strict()` schema like `QuoteTokenProfileSchema`.
- `/journey?r=<token>` verifies, restores the state, then `router.replace` drops `r` from the URL.
- UI: "Continue on another phone" in the header overflow → bottom sheet with a QR (`qrcode`) + Copy link + the line "This link holds your answers, not your name or documents; it expires in 24 hours."
- KYC is never resumed: documents and consent are redone on the new phone (consent is per device by design).

**Tests:** a schema test that the token cannot carry free text, GSTIN or name; forged / expired → a clean restart with a toast.

### B4 — "Ask Sathi" (COULD, ~1.5 h)
- Three chips on S3: "Why not cheaper?", "Can I add a line later?", "What if I have no GST?", plus a 200-character text box.
- They go through the existing AI path: scrubber in, `explanationGuard` out (no rupee amounts, no banned claims), template fallback, the daily cap. The answer appears in the `SathiGuide` bubble. The AI receives the bundle *summary* (product names and the rule reasons), never a price to change, and its output never changes the quote.

**Tests:** the guard blocks an answer containing "₹1"; template fallback when no key is configured; the break-it A3 X-ray still holds.

### B5 — Installable app (COULD, after a green E-final, ~1.5 h)
- A hand-written `public/sw.js` that caches only `/_next/static/*`, icons, fonts and an `/offline` page. **No API caching, no POST queue** (Round 2 H4 risk). Registered from a nonce'd inline script.
- If the CSP or Next caching misbehaves on the first try, drop it and record why.

### E-final — Re-verify (MUST, last, ~2 h)
- CHECKS + `npx.cmd playwright test --project="Mobile-390x844"`.
- Lighthouse mobile on `/` and `/journey`: performance ≥ 0.90 (baseline 0.97 / 0.99), accessibility ≥ 0.95. Save as `docs/lighthouse-*-r3.json`.
- `docs/audit/walk.mjs`: 0 tap targets under 44 px in Customer mode, no horizontal overflow at 360/390/430 px.
- axe: zero serious or critical violations on every journey step, in both modes.
- A calm-mode run: the whole E2E journey with `reducedMotion: "reduce"`.
- JS budget: the `/journey` First Load JS delta versus the Round 2 build is reported.
- New screenshots en/hi/pa → `docs/audit/screens/r3-*`.
- Update `docs/DEMO_SCRIPT.md`, `docs/JUDGE_QA.md`, `plan/2_SOLUTION_BUILT_AND_VALIDATED.md`, `docs/I18N_REVIEW.md`.

---

## 7. Considered and not doing (with reasons)

| Idea | Decision | Why |
|---|---|---|
| Three.js / react-three-fiber in the journey | **No** | A large bundle and GPU/battery cost on budget phones, for depth CSS 3D gives us. Can be revisited only as a lazy landing-page extra on capable devices, after a green E-final. |
| Lottie / Rive animations | **No** | They need a player runtime. Inline SVG + framer-motion covers it, with no asset pipeline. |
| PIN-code serviceability dataset | **Replaced** by the city picker (E4) | The 22-city tier map already exists in code, with no licence question and no new data. A PIN only adds precision we can't back with real coverage data. |
| Live tracker stream (SSE) | **Replaced** by `/track/[token]` (B1) | The timeline is a pure function of the order date and the clock. There is nothing for a server to push, and a stream adds function time on Vercel for no customer gain. |
| Receipt PDF library | **Replaced** by a PNG via `next/og` (B2) | No new dependency. Shop owners share images on WhatsApp more readily than PDFs. |
| Web push notifications | **No** | The server would have to store each device's push subscription: a new stored identifier, against "Forget". The calendar entry + WhatsApp share + tracking link cover "remind me". |
| Real WhatsApp Business API | **No (roadmap)** | Needs phone numbers on our server and Meta business verification. |
| Real UPI autopay / payment gateway test mode | **Human decision** | Gateways usually need their own checkout script (breaks the third-party-script rule), and it is real payment infrastructure. |
| Real DigiLocker / Setu sandbox | **Roadmap** | Partner sign-up and approval are human tasks with unknown lead time. |
| Real camera document scan | **No** | `Permissions-Policy: camera=()` is deliberate. The demo uses sample documents; the scan is a labelled simulation. |
| Accounts / order database | **No** | It breaks "Forget", one of the strongest judge stories. |
| Fourth language (Marathi) | **Later** | Hindi and Punjabi still need native review of the new strings first (AGENTS.md rule). |

---

## 8. Risk register

| Risk | Where | Likelihood | Mitigation |
|---|---|---|---|
| The demo breaks on stage because of new animation | E3–E8 | Medium | Every effect has a calm path; E-final runs the full E2E in calm mode; the presenter can add `?calm=1` (force calm) as a last resort. |
| Bundle growth hurts Lighthouse | E3 | Medium | LazyMotion + `m`, the 60 KB gate in E3, a Lighthouse check in each task that adds UI. |
| Judges miss the proof pages | E2 | Medium | The `/inside` hub, `?inside=1` in the demo script, and the footer link on every page. |
| The city change alters quotes judges saw before | E4 | Low | Only no-GSTIN tier-1 cities change (P03 becomes eligible); the rule is unchanged, only its input. Tests name both cities. |
| Hindi shaping in `next/og` | B2 | Medium | Test first; fall back to an English-only receipt image with a note. |
| A tracking link in the URL is shared widely | B1 | Low | It carries no PII by design, expires in 72 h, `no-referrer`, `noindex`; the screen says who can see it. |
| `useSearchParams` / Suspense build error | E1 | High (known Next 15 behaviour) | Wrap the journey page body in `<Suspense>`; `build` is in CHECKS. |
| Hindi/Punjabi copy not reviewed in time | all | Medium | Every new string goes into `I18N_REVIEW.md` in the same commit; English fallback is never shown inside hi/pa screens. |

---

## 9. How we will know it worked (measurable)

| Measure | Today | Target | How measured |
|---|---|---|---|
| Phone Back stays in the journey | No (N1) | Yes, on every step | `e2e/navigation.spec.ts` |
| Answers kept on back | No (N2, N3) | Yes | same spec |
| Taps from landing to a price (no GSTIN, defaults) | Measure in E1 with the walk script | Not more than today | `walk.mjs`, extended to count taps |
| Developer artefacts visible in Customer mode | The judge/operator items in §1.2 | 0 | `e2e/modes.spec.ts` |
| Lighthouse mobile performance home / journey | 0.97 / 0.99 | ≥ 0.90 / ≥ 0.90 | E-final |
| Tap targets < 44 px | 2–6 per page | 0 in Customer mode | `walk.mjs` |
| No-GSTIN tier-1 city quote correctness | Wrong tier (G3) | Correct | domain + API tests |
| Things a customer can keep | 0 | Receipt image, tracking link, calendar entry | E7, B1, B2 |

---

## 10. New demo story (replaces the opening of `docs/DEMO_SCRIPT.md` in E-final)

1. **"Watch a shop owner do it."** In Customer mode and in Hindi: tap the shop type, tap Mumbai, tap "No GSTIN", say "मुझे इंटरनेट और CCTV चाहिए" into the mic. The box fills and the price counts up. Press phone Back: the answers are still there.
2. **"Watch it ship."** Sample documents get scanned with their pills. Authorise autopay (Simulated). Confetti, then the van on the route. Save the receipt image and share it to WhatsApp.
3. **"Now break it."** Switch to `?inside=1` and open `/break-it` and `/verify` (the Round 2 USP, unchanged). Then scan the tracking QR with a judge's phone: the order opens there, with no account and no database.

---

## 11. Decisions for the human before E1 starts

1. ~~Which cut line?~~ **Decided 2026-11-25: Recommended (~23.5 h).** In scope: E1, E2, E3, E5, E7, B2, E4, B1, E6, E8, E-final. Out of scope unless the human adds them later: B3, B4, B5.
2. ~~Inside mode or remove pages?~~ **Decided 2026-11-25: Inside mode.** Nothing is deleted.
3. ~~R-final first or E1 now?~~ **Decided 2026-11-25: finish Round 2 R-final first.** The human merges it, then E1 starts from an up-to-date `main`.
4. ~~G3 city fix?~~ **Decided 2026-11-25: yes, fix it.** No-GSTIN tier-1 shops may now be offered P03; the rules are unchanged, only the tier input.

**All decisions are made.** Status changes from DRAFT to APPROVED once this file is committed to `main`.
