# Phase V4 — Cart, checkout, mock payments, offers

**Why:** it turns a quote into an order the way shoppers expect (Amazon-style): a cart, a clear checkout, several payment choices, honest offers, and a receipt. Prices are always recomputed by the rules, and no real money ever moves.

---

## V4a — Guest cart → merge on sign-in; `/cart` bundle page

**Task instructions:**
```
1. Cart service: guest cart in Redis cart:{guestId} (httpOnly guest cookie, 7 days);
   on sign-in, merge into Postgres carts/cart_items; quantities clamped by the rules.
2. /cart: lines built ONLY from buildBundle/quote() over the cart's product ids for the
   profile (dependency auto-adds shown with "Added because <product> needs it (R_DEP)");
   add-on suggestions with alsoAdds disclosure; monthly vs yearly toggle (yearly from
   quote.yearlyPlan); setup fee; "Save for later" (account); empty state with popular
   products; "Checkout" button.
3. Add-to-bundle buttons on /products and /products/[id] update the cart
   (optimistic UI with TanStack Query, rollback on error, sonner toast).
4. Tests: cart total = quote() for the same items; a client-sent price is ignored; the
   merge keeps both guest and account items without duplicates; E2E @smoke: add 2
   products → /cart shows the recomputed total.
```
**You should see:** add Biz 5G AirFiber + Cloud CCTV from product pages → a cart badge count → http://localhost:3000/cart shows both lines, the total, and the yearly saving.

---

## V4b — Checkout + `createOrder` transaction — PLAN FIRST

**Task instructions:**
```
Read plan/V2_BLUEPRINT.md §2 flow 4 and the blueprint document's order rules.
1. /checkout (sign-in required → the V3a sign-in sheet if not signed in, then return):
   review items (recomputed), business profile (masked), install address (city + area
   only, demo), consent checkboxes (reuse the existing consent token flow), payment
   method choice.
2. src/server/orders/createOrder.ts: one Postgres transaction → recompute via
   buildBundle + quote() (never the client), insert orders (idempotency_key UNIQUE;
   catch the unique violation → return the existing order), order_items, order_events
   (PENDING), outbox(OrderCreated); expires_at = now + 15 min. Keep the existing signed
   order token for /verify and /track compatibility.
3. The existing /api/order keeps working for the journey: it calls createOrder when
   signed in; guest journey orders keep the token-only path (documented).
4. Tests: a race (two parallel requests, same key) → one order; same key + different
   body → 409; the total equals recompute even if the client sends ₹1; IDOR on order
   read; the outbox row exists in the same transaction (roll back → none).
```
**You should see:** signed in as Ramesh with a cart → http://localhost:3000/checkout → review → choose UPI → "Place order" goes to the payment page (V4c). Drizzle Studio shows a PENDING order with `order_items` and an outbox row.

---

## V4c — Mock payments: adapter, `/pay/mock`, signed webhook, expiry, receipt — PLAN FIRST

**Needs:** `PAYMENT_PROVIDER=mock`, `MOCK_WEBHOOK_SECRET` → `SETUP_ACCOUNTS.md §5`.

**Task instructions:**
```
1. src/server/payments/: PaymentProvider interface (createIntent, verifyWebhook,
   getStatus, refund) + MockProvider; getProvider() by env.
2. /pay/mock/[intentId] (big "Test mode — no real money" banner): UPI QR (qrcode),
   "Pay with UPI ID" (any demo id like ramesh@upi), "Set up UPI Autopay (monthly)",
   "Pay yearly (save 10%)"; outcome buttons Success / Failure / Slow bank (20 s) /
   Double tap. NEVER ask for card numbers.
3. The outcome → the server posts a webhook to /api/payments/webhook signed with
   HMAC-SHA256 over the raw body (MOCK_WEBHOOK_SECRET); the webhook verifies the
   signature on the raw body, dedupes by provider_event_id (UNIQUE), and in one
   transaction marks payments + orders PAID (or FAILED → order CANCELLED), writes
   order_events + outbox(PaymentCaptured/Failed).
4. Return page /order/[id]: "Confirming payment…" with polling until the webhook lands;
   success → confetti (CSS, reduced-motion aware), receipt PNG via next/og (items,
   totals, trace id, /verify QR), "Track installation"; failure → retry with a fresh
   idempotency key.
5. Expiry: a function cancelling PENDING orders past expires_at (V5a schedules it;
   now callable from the demo drawer "Run jobs now").
6. /account/orders lists orders with status chips.
7. Tests: bad signature → 400; replayed event → 200 and no second capture; amount in
   the intent = order total; slow bank → the UI waits then succeeds; double tap → one
   payment; expiry cancels; E2E @smoke: cart → checkout → pay Success → order page
   PAID → receipt PNG loads.
```
**You should see:** the full purchase: http://localhost:3000/cart → Checkout → Pay page (test-mode banner, UPI QR) → **Success** → "Payment confirmed" + receipt + tracker link. Try **Failure** → "Payment failed — retry". Try **Double tap** → still one order in `/account/orders`.

---

## V4d — Offers engine + Demo offer badges + urgency nudges

**Task instructions:**
```
1. src/domain/offers.ts (pure): evaluate offers (from Mongo, passed in) against
   profile + cart + now → applicable offers with benefit lines computed by code. Only
   "Pay yearly −10%" changes the price (existing rule); demo offers that change the
   price (setup fee waived with Secure Wi-Fi) must flow through quote() as a named,
   versioned rule R_OFFER_<ID> and appear on /trust; purely informational offers
   (install-slot urgency, "N businesses picked this today") never change prices.
2. UI: an offer strip on /cart and S3; "Demo offer" badge on every demo offer; a
   countdown for quote expiry (real token expiry); "Book installation before <day> →
   slot within 3 days" from the tracker simulation.
3. Tests: offer eligibility table-driven; the price changes only via a registered rule;
   the countdown equals token expiry; no offer without a Demo label unless it's the
   yearly rule.
```
**You should see:** in `/cart`, adding Secure Wi-Fi shows "Setup fee waived (Demo offer · R_OFFER_WIFI)" and the total drops by exactly that fee; the quote shows "Price held for 1:54:20".
