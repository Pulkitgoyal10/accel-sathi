# Accel Sathi — Judge Q&A: 15 Hardest Questions & Honest Answers

**Airtel SYNC | Track A "Project Udyam Digital" Hackathon 2026**  
**Constraint:** Exactly 3 clear, honest sentences per answer.  

---

### Q1: Is the AI actually deciding telecom prices or eligibility?
**Answer:** No, the LLM has zero authority over pricing, bundle creation, or KYC outcomes. All 25 catalogue products, eligibility conditions, and monthly bundle prices are computed deterministically by pure TypeScript domain functions in `src/domain/`. The AI only parses unstructured text into schema-checked JSON and translates pre-computed recommendations into Hindi, Punjabi, or English.

---

### Q2: What happens if an applicant has no GSTIN registration?
**Answer:** The applicant is never blocked because 15 out of our 25 commercial catalogue products are explicitly marked GST-free. Business owners without a GSTIN can skip directly to plan recommendations and complete KYC using Udyam, shop establishment certificates, or electricity bills. This directly addresses the 30% of micro-enterprises currently dropping out due to GSTIN prerequisites.

---

### Q3: How do you prevent sensitive business documents and personal data from leaking?
**Answer:** Accel Sathi implements a zero-storage architecture where the server maintains no persistent database of applicants or uploaded identity files. Session state lives solely in the applicant's browser tab, while orders and consents are represented as short-lived, cryptographically signed `jose HS256` tokens. All API routes enforce strict redaction via a pre-AI PII scrubber and `logSafe` masking.

---

### Q4: Which parts of the prototype are real code versus simulated?
**Answer:** The rules engine, GSTIN modulo 36 checksum, catalogue eligibility logic, transparent pricing calculator, and Gemini LLM integration are 100% production code verified by 160+ unit tests. External government registries (GSTN, Udyam), document OCR extraction, Aadhaar e-Sign, and UPI AutoPay mandates are simulated using 12 realistic specimen small businesses. Every simulated component is clearly tagged on screen with a visible "Simulated" badge.

---

### Q5: What happens if the Gemini API goes down, times out, or hits rate limits?
**Answer:** The system fails closed to a deterministic rule-based template engine that generates grammatically accurate explanations in Hindi, Punjabi, and English. A circuit breaker automatically retries once with `gemini-3.5-flash-lite` on quota or model errors before falling back to local templates. The user experience remains uninterrupted, and the UI transparently displays a "Template" badge instead of "AI-explained".

---

### Q6: How does voice typing work and is the user's voice recorded or sent to your servers?
**Answer:** Voice typing uses the browser's native Web Speech API with strict same-origin permissions (`microphone=(self)`). We never capture, transmit, or record audio streams on our servers; speech is converted to text entirely by the browser engine. The resulting text transcript is scrubbed for phone numbers and personal identifiers client-side before submission.

---

### Q7: How does Accel Sathi reduce activation turnaround from 17.6 days down to 5 to 8 days?
**Answer:** By automating feasibility checks and instant digital KYC at the time of initial inquiry rather than post-visit. Physical sales visits and paper verification—which account for 827 of 4,632 historical funnel drops—are eliminated for eligible standard bundles. The live tracker assigns installation slots and dispatches hardware within 48 hours of order signing.

---

### Q8: What prevents prompt injection attacks from altering plan rates to ₹1?
**Answer:** The AI has no tools and receives untrusted user text strictly marked as DATA within system prompts. Even if an injection forces the LLM to output a modified price in its text explanation, the actual order total is computed exclusively by `src/domain/bundle.ts` from catalogue metadata. The pricing engine ignores any prices suggested by the user or the language model.

---

### Q9: How do you comply with India's Digital Personal Data Protection (DPDP) Act 2023?
**Answer:** We implement itemized, bilingual purpose consent cards prior to document verification in Step 4. Under our zero-storage architecture, personal records are not retained on our servers after session expiration. Signed consent tokens carry strict 2-hour validity windows and purpose-specific claims that expire automatically.

---

### Q10: How do you verify address proofs when utility bills often use proprietor names instead of trade names?
**Answer:** Our KYC verification engine (`src/domain/kyc.ts`) implements fuzzy matching algorithms that distinguish trade names from legal proprietor names. If an electricity bill or signatory ID matches the proprietor name recorded in the Udyam registry, the document is approved. When discrepancies exceed threshold limits, the application is routed to human review within 2 hours rather than outright rejection.

---

### Q11: How did you calculate the commercial impact and 58% increase in customer activations?
**Answer:** All metrics on `/impact` are computed by `scripts/build-aggregates.ts` from 5,000 synthetic SMB leads. We identified that 1,485 of 4,632 historical dropouts occurred due to visit delays, complex quoting, and KYC friction—all preventable in a digital journey. Reallocating the fixed ₹5.54M marketing budget to higher-converting digital channels yields up to 58% more active customers under base assumptions.

---

### Q12: Why did you build a WhatsApp skin alongside the primary web journey?
**Answer:** Over 80% of Indian micro-merchants conduct business operations primarily through WhatsApp rather than desktop portals. Both the `/journey` web app and `/whatsapp` interface drive the exact same backend state machine, pricing engine, and API routes. This ensures complete feature and pricing parity whether a kirana owner uses a web browser or a chat interface.

---

### Q13: Can malicious users scrape your server to extract the list of verified GSTINs or businesses?
**Answer:** No, our server exposes zero search, listing, or bulk export endpoints for synthetic registries or specimen data. Lookups require exact, full identifiers and enforce strict sliding-window rate limiting of 10 requests per minute. Valid, invalid, and unknown queries return identical response timing classes and data structures to prevent timing enumeration attacks.

---

### Q14: How does Accel Sathi handle multi-site businesses with branches in different cities?
**Answer:** The advisor detects multi-site requirements and bundles centralized billing with multi-location fibre connections. Product eligibility checks verify coverage tier by tier across all specified commercial sites. Hardware quantities and landline counts scale automatically based on the staff count at each location.

---

### Q15: Why didn't you use an existing open-source ERP or billing framework like ERPNext?
**Answer:** In our architectural review, no open-source ERP provided an integrated, mobile-first, GSTIN-optional telecom recommendation engine with zero-storage DPDP compliance for Indian MSMEs. Heavy ERP frameworks store extensive persistent customer records, directly violating our zero-honeypot design. Accel Sathi was built from first principles with pure TypeScript domain rules to ensure lightweight, verifiable execution.
