# Phase V2 — Products like a real store: content, photos, listing, detail, navigation

**Why:** today a product is a line on a receipt. Owners shop by seeing, comparing and trusting. This phase gives every one of the 25 products a rich page in three languages. Eligibility and prices still come only from the rules.

---

## V2a — Product content (en/hi/pa) in Mongo + image pipeline

**Needs:** `PEXELS_API_KEY` (optional, `SETUP_ACCOUNTS.md §3`).

**Task instructions:**
```
1. scripts/content/products/*.json (25 files, source of truth in git) → seeded into
   Mongo product_content by db:seed (replacing V1d stubs). For each product: headline,
   4–6 highlights, 120–180-word description, category-specific specs, 5 FAQs, all in
   en/hi/pa (Hindi/Punjabi appended to docs/I18N_REVIEW.md for human review), model3d
   kind, 6 sample reviews per MOCK_DATA_SPEC. Facts must match catalogue.json (speeds
   from product names, install days, contract months, prices NOT written in content —
   prices are rendered from the catalogue at runtime). Never use Airtel logos or claim
   real Airtel specs beyond the catalogue.
2. scripts/build-images.ts: if PEXELS_API_KEY is set, search Pexels per product with a
   curated query list (router, fibre cable, office wifi, cctv camera, sim card, iot
   sensor, delivery van, cloud server, …), download 3 landscape images, keep the
   photographer + URL; else generate branded placeholder art (SVG → WebP). Use sharp to
   produce 400/800/1200 w WebP + AVIF + blur placeholder into
   public/products/<id>/. Write docs/ASSET_CREDITS.md. Commit the optimised files (keep
   the total under 15 MB; report the size).
3. src/server/products.ts: getProductView(id, locale) = catalogue (code) + content
   (Mongo via cached(), tag product:<id>, TTL 600) + live popularity (Redis) +
   eligibility for an optional profile (src/domain). Zod-typed result.
4. Tests: every catalogue product has content in 3 locales; no price digits appear in
   content descriptions (regex); getProductView merges correctly; cache hit on the
   second call.
```
**You should see:** `public/products/P01/` has WebP/AVIF images; `docs/ASSET_CREDITS.md` lists sources; Atlas `product_content` has 25 rich documents.

---

## V2b — `/products` listing, filters, sort, search

**Task instructions:**
```
1. /products (server component + small client islands), ISR revalidate 300 with tags.
   Category tabs (Connectivity, Communication, Cloud & Productivity, Security,
   IoT & Physical); filters: "No GSTIN needed" (R_GSTIN with hasGstin:false; default ON
   for guests without a profile), "Fits my business" (segment from the saved profile or
   a quick 1-tap chooser), install time, price range; sort: Best fit (TOPSIS for the
   profile), Price, Popular today (Redis counts), Fastest install.
2. Product cards: image (next/image + blur), name, 2 highlights, price per month from
   the catalogue (en-IN), install estimate, badges from rules, "Picked by N businesses
   today" (real Redis count; hidden when 0), Add to bundle, Compare checkbox.
3. Client search with Fuse.js over name/highlights/category in the active locale plus
   simple Hinglish synonyms (wifi→वाई-फाई, camera→कैमरा, bill→बिल); empty-state
   suggestions.
4. Redirect /browse → /products?nogstin=1 (keep the old e2e passing by updating its URL
   expectation as old → new).
5. Tests: filter = rule output (not hard-coded IDs); sort by fit equals TOPSIS order;
   search finds "camera" in hi and en; E2E @smoke: /products loads at 390 px, filter
   toggle changes count, search works.
```
**You should see:** http://localhost:3000/products — a photo grid, category tabs, a "No GSTIN needed" chip (15 products), switching to "Fits my business: Clinic" re-sorts, and typing "camera" finds Cloud CCTV.

---

## V2c — `/products/[id]` detail page

**Task instructions:**
```
1. Server-rendered detail page (ISR + tags): swipeable gallery (embla) with zoom and
   blur placeholders; a "3D view" button placeholder (wired in V9c); title, monthly
   price + setup fee from the catalogue; install estimate from computeTrackerTimeline;
   "Works for you?" badge (eligibility for the saved/guest profile with the rule reason
   + link to /trust#rule-<ID>); highlights; specs table; FAQ accordion (Radix);
   "Frequently bought together" (requiresOneOf + ADDON_SLOTS + popularity, with the
   alsoAdds disclosure); "Sample reviews (demo)" with rating summary; "Ask Sathi about
   this" button placeholder (wired in V6c); sticky bottom bar on mobile: price + Add to
   bundle.
2. Structured data (JSON-LD Product without price claims beyond the catalogue) and
   per-locale metadata.
3. 404 for unknown ids (same shape and timing class as other misses).
4. Tests: price on page = catalogue mid price; the eligibility badge flips for a
   no-GSTIN profile on a GSTIN-required product with R_GSTIN's reason; bought-together
   never offers an ineligible product; E2E @smoke at 390 px.
```
**You should see:** http://localhost:3000/products/P04 — gallery, price, "Works for you? ✓" with the reason, specs, FAQs, sample reviews, "Frequently bought together". http://localhost:3000/products/P03 as a no-GSTIN guest shows "Needs an active GSTIN (R_GSTIN)".

---

## V2d — Header, navigation, mobile tab bar, compare, search palette

**Task instructions:**
```
1. Fix the header overflow (the language button is clipped at ~1550 px): new header =
   logo · Products · Journey · WhatsApp · Impact · Console · Trust · search · language
   · bell (placeholder) · account (placeholder). Overflow menu below 1280 px; never
   clips at any width from 360 to 1920 (test at 360, 390, 768, 1024, 1280, 1550, 1920).
2. Mobile bottom tab bar (< 768 px): Home, Products, Ask Sathi (placeholder), Cart,
   Account; safe-area insets; 44 px targets; hides while the keyboard is open.
3. Compare: up to 3 products; sticky compare tray; /compare?ids= page with a side-by-side
   specs table, prices from the catalogue, eligibility per product.
4. cmdk search palette (Ctrl+K / search icon): products, pages, FAQs.
5. Install shadcn/ui primitives used so far (Button, Sheet, Dialog, Tabs, Badge,
   Accordion) on the existing Radix packages; keep the Sathi theme tokens.
6. Tests: no horizontal overflow at every listed width on /, /products,
   /products/P04, /journey (Playwright, new widths project or a loop); compare max 3.
```
**You should see:** at every window width the header fits (try dragging the window from wide to narrow); on a phone-size window a bottom tab bar; compare 3 products → a side-by-side table.
