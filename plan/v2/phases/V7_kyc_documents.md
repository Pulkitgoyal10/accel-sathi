# Phase V7 — Real document reading + human review queue

**Why:** "KYC paperwork" is leak L3. Reading a document automatically, then letting rules decide and humans review mismatches, is the strongest live demo of "AI explains, rules decide".

---

## V7a — Document extraction → Mongo (TTL) → rules → `kyc_cases` — PLAN FIRST

**Needs:** `GEMINI_VISION_MODEL` → `SETUP_ACCOUNTS.md §8`.

**Task instructions:**
```
1. S4: for each of the 4 document types, "Use a sample document" (the existing
   specimen PNGs) or "Upload" (image/PDF ≤ 4 MB; a camera capture input on mobile — update
   Permissions-Policy camera=(self) only for this route, document why). A banner:
   "Demo — upload only the sample documents, never real ones."
2. POST /api/kyc/extract: the file is held in memory only (never written to disk, blob
   storage or logs); Gemini vision with a strict Zod response schema per doc type
   (name, trade name, GSTIN/Udyam number, address, date, signatory last 4…); fields
   masked immediately (GSTIN first 2 + bullets + last 4; signatory last 4); confidence
   per field; low confidence → NEEDS_REVIEW, never a guess.
3. Save the masked fields + confidences in Mongo doc_extractions (TTL 30 days); create
   or update kyc_cases in Postgres with status and rule_codes from the EXISTING kyc.ts
   cross-checks (extraction is input, rules decide). Fix-it sentences from the
   existing AI touchpoint.
4. Fallback: AI off/quota → the existing pre-extracted specimen JSON path (labelled
   "Simulated OCR").
5. Tests: the image is never persisted (spy on fs and the DB); the response contains
   only masked values; a name mismatch specimen (K07) → NEEDS_REVIEW with the right
   rule code; low confidence → NEEDS_REVIEW; the TTL field set; prompt injection text
   inside a document image doesn't change the outcome (fixture).
```
**You should see:** at S4 tap **Use sample → GST certificate (K07)** → "Reading document…" → extracted masked fields with confidence bars → "Name doesn't match — sent for human review (KYC rule …)".

---

## V7b — Console review queue + reviewer sign-in + hash-chained audit log

**Task instructions:**
```
1. Reviewer role (persona Arjun); /console requires the reviewer role for the queue
   (the public demand panel stays visible to everyone).
2. Queue: NEEDS_REVIEW cases (seeded 70+ and live ones) sorted by age; open a case →
   rule codes with links to /trust, masked extracted fields + confidences, the AI-drafted
   PII-free brief, history; actions Approve / Request fix (choose a reason) / Reject →
   kyc_cases updated, a notification to the user (V5), an audit_log entry.
3. audit_log hash chain: hash = sha256(prev_hash + canonical entry); a verifier
   function + GET /api/audit/verify (reviewer only) → {intact, entries, firstBadId?};
   /trust shows "Audit chain intact · N entries · checked <time>".
4. Tests: a non-reviewer cannot act (403/404); every action writes exactly one chained
   entry; tampering with a row → the verifier reports the bad id; the user receives
   the notification.
```
**You should see:** sign in as Arjun (`arjun@demo.test` / `246810`) → `/console` → **Review queue (70+)** → open Gurpreet's case → Approve → the queue count drops. `/trust` shows "Audit chain intact".
