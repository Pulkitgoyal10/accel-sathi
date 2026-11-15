# Accel Sathi — Privacy Notice

**Project:** Hackathon Prototype &ldquo;Accel Sathi&rdquo; for Airtel SYNC | YTL Hackathon 2026 (Track A &ldquo;Project Udyam Digital&rdquo;)  
**Effective Date:** 15 July 2026  
**Governing Standard:** Digital Personal Data Protection Act (DPDP Act 2023)  

---

### In Plain Words: We Do Not Store Personal Data

Accel Sathi is designed under the **&ldquo;Explain, Decide, Forget&rdquo;** architecture. The server has **zero database of people**, zero user accounts, and zero saved documents. State lives entirely within your browser tab during your session. When you close the tab, your journey data vanishes.

---

### 1. What We Collect

We only process data that you explicitly type or select in your session:
- **Business Details:** Your business type (e.g. retail shop, clinic, office), number of staff, number of sites/branches, current internet setup, and telecom needs.
- **Business Identifier (Optional):** Your GSTIN or Udyam Registration Number, if you choose to enter one.
- **Specimen KYC Proofs (Demo Only):** In this prototype, you select one of 12 fictional specimen applicants (K01 to K12) with synthetic documents. Real customer documents are never accepted or processed.
- **Consent Flags:** Explicit checkboxes indicating your agreement for AI advisor processing, document verification, and order provisioning.

### 2. Why We Collect It

Every piece of data serves one specific, immediate purpose:
- **Plan Discovery:** To calculate which telecom bundles fit your business and verify speed, SLA, and hardware eligibility.
- **Transparent Pricing:** To calculate exact, itemized recurring rentals and setup charges with no hidden fees.
- **KYC Verification:** To simulate compliance checks required under Indian Department of Telecommunications (DoT) regulations.
- **Installation Tracking:** To generate a vertical provisioning timeline and delivery estimates.

### 3. How Long We Keep It (Retention)

- **Browser Tab:** Your session answers stay in your browser tab's temporary memory (`sessionStorage`) only while the tab is open.
- **Expiring Tokens:** Order confirmations and consent acknowledgments are cryptographically signed tokens (`jose HS256`) that expire automatically after **2 hours**.
- **Server Storage:** **Zero seconds.** The server does not store your name, phone number, address, or business registration in any database or file.

### 4. How to Delete Your Data

Because no data is stored on our servers, deletion is instantaneous:
- Simply close your browser tab, or tap **&ldquo;Reset Journey&rdquo;**.
- All journey data, answers, and temporary tokens are immediately purged from your device.

### 5. Consent and Your Rights

Under the DPDP Act 2023:
- **Prior, Explicit Consent:** In Step 4, you must check separate, un-ticked boxes before any document analysis occurs.
- **Purpose Limitation:** Your data is never cross-sold, shared with data brokers, or used to train third-party machine learning models.
- **Right to Withdraw:** You may withdraw consent at any point by closing the session.

### 6. What is Real vs. What is Simulated

To maintain complete transparency, all mock components carry a visible **&ldquo;Simulated&rdquo;** badge on-screen:
- **Real:** Product catalogue, speed and hardware rules, mathematical pricing engine, GSTIN Mod-36 checksum, PII scrubber, and cryptographic token signing.
- **Simulated:** Government GSTIN/Udyam registry queries (synthetic lookup tables), document OCR extraction (12 specimen files), DigiLocker integration, SMS OTP verification, Aadhaar e-Sign, UPI Autopay mandate, and WhatsApp web skin.

### 7. Grievance Officer & Contact Placeholder

In accordance with Section 10 of the DPDP Act 2023, Indian small businesses have the right to transparent human assistance and grievance redressal:

- **Data Protection Officer (Placeholder):** Grievance Officer, Accel Sathi Project Udyam Digital
- **Email:** `privacy@accel-sathi.internal` *(Demo placeholder)*
- **Response SLA:** Human advisor callback within **2 hours** (accessible via the *"Talk to a person"* button on Steps 2 and 5).
- **Physical Address (Placeholder):** Airtel Centre, Plot No. 16, Udyog Vihar, Phase-IV, Gurugram, Haryana - 122015, India
