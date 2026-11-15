# Accel Sathi — Quality Gate Report (Phase P11)

**Date**: 2026-11-15  
**Version**: 0.1.0 (Hackathon Prototype)  
**Host Environment**: Windows / Chromium Headless  

---

## 1. Executive Summary

| Verification Suite | Target | Result | Status |
|:---|:---|:---|:---:|
| **Playwright E2E Suite** | 8 tests across 5 viewports | **40 / 40 Passed (100%)** | **PASS** |
| **Deliberately Hostile Suite** | 4 security attack vectors | **4 / 4 Passed (100%)** | **PASS** |
| **Vitest Unit & Domain Suite** | Full test coverage | **159 / 159 Passed (16 test files)** | **PASS** |
| **ESLint & TypeScript** | Strict mode, zero errors | **0 errors, 0 warnings** | **PASS** |
| **Lighthouse Mobile `/`** | Perf 85+, A11y 95+, BestPractices 95+ | **Perf: 97, A11y: 100, BP: 96** | **PASS** |
| **Lighthouse Mobile `/journey`** | Perf 85+, A11y 95+, BestPractices 95+ | **Perf: 99, A11y: 100, BP: 96** | **PASS** |
| **Lighthouse Mobile `/impact`** | Perf 85+, A11y 95+, BestPractices 95+ | **Perf: 99, A11y: 100, BP: 96** | **PASS** |
| **Horizontal Scroll** | `scrollWidth <= clientWidth` at all viewports | **Zero overflow across all routes** | **PASS** |
| **Axe Accessibility Check** | Zero serious/critical violations | **0 violations across all 5 viewports** | **PASS** |

---

## 2. Playwright Viewport Coverage & Scenarios

### Viewport Projects
- `iPhone SE`: 375 × 667, DPR 2
- `Pixel 7`: 412 × 915, DPR 2.625
- `iPad`: 768 × 1024, DPR 2
- `Desktop Chrome`: 1280 × 800
- `Mobile 360x800`: 360 × 800 (strict low-end mobile constraint)

### Scenarios Tested
- **Test a (Happy path in Hindi)**: Retail shop with 2 staff, no GSTIN, accepts ₹6,642/mo bundle, passes KYC with specimen K03, and views live installation timeline.
- **Test b (GSTIN path)**: Valid GSTIN confirmation; 1-character typo triggers `DID_YOU_MEAN` proposal without auto-binding; cancelled GSTIN displays warning pill and unlocks 15 GST-free products.
- **Test c (KYC edge scenarios)**: K01 applicant evaluates to `Blocked for GST products`; K07 name-mismatch applicant evaluates to `Human review`.
- **Test d (Dual-channel parity)**: `/whatsapp` conversation produces mathematically identical bundle configuration and monthly total as `/journey`.
- **Test e (State preservation)**: Switching language mid-journey preserves all user form inputs; browser Back button keeps previous step state intact.
- **Test f (Offline AI resilience)**: Running with AI fallback returns deterministic rule-based template recommendations without failure.
- **Test g (Horizontal scroll validation)**: Evaluates `scrollWidth <= innerWidth` across `/`, `/journey`, `/whatsapp`, `/impact`, `/console`, and `/trust`.
- **Test h (Keyboard accessibility & Axe check)**: Full keyboard-only walk through journey and automated Axe accessibility scan with zero serious or critical violations.

---

## 3. Deliberately Hostile Security Audit (`npm run test:hostile`)

- **Check 1: Rapid Lookups Rate Limiting**: 11 rapid requests from single client IP triggers HTTP 429 Too Many Requests with valid `Retry-After: 60`.
- **Check 2: Payload Ceiling Guard**: 20 KB payload rejected with HTTP 413 `PAYLOAD_TOO_LARGE` (10 KB limit enforced).
- **Check 3: Malformed JSON Guard**: Broken JSON syntax rejected with HTTP 400 `INVALID_JSON` with zero internal stack traces exposed.
- **Check 4: Prompt Injection Defense**: Hostile adversarial inputs attempting to set price to 1 rupee or exfiltrate system instructions are safely neutralized. Pure domain rules preserve pricing integrity.

---

## 4. Mobile Lighthouse Audit Scores

Audited via official Lighthouse CLI with `--form-factor=mobile --screenEmulation.mobile`:

| Route | Performance (Target 85+) | Accessibility (Target 95+) | Best Practices (Target 95+) |
|:---|:---:|:---:|:---:|
| **`/` (Home)** | **97** | **100** | **96** |
| **`/journey`** | **99** | **100** | **96** |
| **`/impact`** | **99** | **100** | **96** |

---

## 5. Visual Polish at 360 px Viewport Matrix

| Component | Identified Issue | Remediation Applied | Status |
|:---|:---|:---|:---:|
| `StickyCTA` | Nested interactive elements (`<button><a>`) | Added `href` prop to render `<Link>` directly without parent button | **FIXED** |
| Typography | Hindi & Punjabi glyph clipping on subscripts/superscripts | Added explicit `line-height: 1.5;` for `[lang="hi"]` and `[lang="pa"]` | **FIXED** |
| `LanguageSwitch` | Compact toggle width under 44 px | Added `min-w-[44px] flex items-center justify-center` | **FIXED** |
| Journey Step Headers | Header bar crowding at 360 px width | Added `flex-wrap gap-2` / `gap-3` to top header containers | **FIXED** |
| `Step4Kyc` | Specimen chips under 44 px tap height | Added `min-h-[44px] flex flex-col justify-center` | **FIXED** |
| `Step5Tracker` | UPI inputs and selects under 44 px | Added `min-h-[44px]` to VPA input and Bank dropdown | **FIXED** |
| `Step5Tracker` | Copy and Demo Speed buttons under 44 px | Added `min-h-[44px] min-w-[44px] justify-center` | **FIXED** |
| `Step5Tracker` | Back to KYC link under 44 px tap target | Added `min-h-[44px] flex items-center justify-center` | **FIXED** |
| `WhatsApp` | Quick replies and specimen picker under 44 px | Added `min-h-[44px]` and `py-2` to buttons | **FIXED** |
| `Stepper` | Missing landmark role on scrollable nav | Added `role="region"` with existing `tabIndex={0}` | **FIXED** |
| Theme Palette | Contrast below 4.5:1 on badges and warning text | Deepened text colors: Brand `#9B001D` (7.1:1 AAA), Success `#0d6347` (5.8:1), Warning `#92400E` (5.5:1) | **FIXED** |
