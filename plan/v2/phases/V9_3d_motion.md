# Phase V9 — Motion and 3D that impress without slowing a cheap phone

**Why:** first impressions win rooms. Every effect must have a budget and a fallback, because the real users are on budget Android phones and flaky networks.

**Budgets for the whole phase:**
- the 3D chunk is ≤ 150 KB gzipped and loads only after first paint
- Lighthouse mobile ≥ 85 performance and ≥ 95 accessibility on `/`, `/products/[id]` and `/journey`
- `prefers-reduced-motion`, Save-Data, low `deviceMemory` (≤ 2) or no WebGL → a static poster

---

## V9a — Motion system + landing redesign

**Task instructions:**
```
1. src/components/motion/: tokens (150–200 ms ease-out; 300 ms for sheets), presets
   (fadeUp, stagger, shared layout card→detail), NumberTicker, all honouring
   useReducedMotion.
2. Journey step transitions, bottom sheets, toasts, cart badge bump, skeleton
   shimmer, success confetti (CSS only).
3. Landing redesign: hero area (poster now; 3D in V9b) with the one-sentence pitch +
   "Get your price in 3 minutes" + "Browse products"; value tiles with tickers from
   aggregates.json (labelled); category carousel with product photos; an animated
   "How Sathi decides" (Explain → Decide → Remember with consent) diagram; trust strip
   (Verify any price · Try to break it · Privacy Center); returning-user card (V3b).
4. Lighthouse CI script (npm.cmd run lighthouse) on /, /products/P04, /journey with the
   budgets above; the report saved in docs/v2/lighthouse/.
```
**You should see:** http://localhost:3000/ — a modern landing with smooth entrance animations, rising counters and product photos. Switch on Windows "Show animations: off" → everything still works without motion.

---

## V9b — 3D hero

**Task instructions:**
```
Add three, @react-three/fiber, @react-three/drei (check current versions' React 19
support). A dynamic import (ssr:false) after first paint. Scene: a low-poly telecom tower
with pulsing signal rings, small floating business icons (shop, clinic, factory)
connected by animated light lines; slow auto-rotate; subtle pointer/scroll parallax;
brand colours; dpr ≤ 1.5; frameloop "demand" when idle; pause when off-screen
(IntersectionObserver). The fallback poster (a pre-rendered WebP of the same scene)
for reduced motion / Save-Data / low memory / no WebGL / CSP failure. No external model
downloads (geometry in code). Test: the fallback renders when WebGL is unavailable
(mock); the bundle-size check of the 3D chunk ≤ 150 KB gz (script fails otherwise).
```
**You should see:** the home page hero shows a slowly rotating 3D tower with signal waves that react to your mouse. On a phone-size window it still loads fast; with Save-Data or reduced motion you see the still image.

---

## V9c — 3D product viewer + studio renders

**Task instructions:**
```
1. Procedural models in code for each model3d kind: router/ONT, SIM card, CCTV dome,
   IoT sensor, phone, Wi-Fi access point, cloud/server rack, shield (security), van
   (fleet). Simple, clean, brand-tinted materials; a shared lighting rig.
2. The product page "3D view" button opens a sheet with OrbitControls (touch-friendly),
   auto-rotate, reset; the same fallbacks.
3. scripts/render-studio.ts: Playwright opens a hidden render page per product and
   saves a 1200x900 studio image into public/products/<id>/studio.webp (used as the
   first gallery image where Pixabay photos are missing, and for OG images).
4. Tests: every catalogue product has a model kind; the viewer fallback; studio images
   exist for all 25.
```
**You should see:** http://localhost:3000/products/P23 → **View in 3D** → a rotatable CCTV camera you can spin with a finger or mouse. Product cards without photos now show clean studio renders.

---

## V9d — Animated order tracker (COULD)

**Task instructions:**
```
On /order/[id] and S5: a 3D (or 2D SVG on fallback) route — van → tower → shop —
whose progress follows order_events; milestone markers with timestamps; AI-narrated
milestone text (existing touchpoint, template fallback); "Simulated clock" label.
Test: progress = the timeline's current stage; the fallback renders.
```
**You should see:** an order page with a small animated van moving along a route as the status advances (run jobs to move it).
