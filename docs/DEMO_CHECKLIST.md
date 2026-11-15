# Accel Sathi — Live Demo Checklist & Presenter Cheat-Sheet

**Airtel SYNC | Track A "Project Udyam Digital" Hackathon 2026**  
**Presenter Roles:** Speaker 1 (Customer & Business Lead) · Speaker 2 (Engineering & Security Lead)  

---

## 1. Startup & Pre-Flight Commands

Run these 3 commands before stepping onto the presentation stage:

```powershell
# 1. Verify secrets hygiene and security barriers
npm.cmd run check:secrets

# 2. Build production assets with self-hosted fonts & static bundles
npm.cmd run build

# 3. Start production server on port 3000
npm.cmd start
```

Open browser tabs:
- **Tab 1 (Primary Demo):** `http://localhost:3000/journey?demo=1`
- **Tab 2 (WhatsApp Skin):** `http://localhost:3000/whatsapp`
- **Tab 3 (Impact & Funnel):** `http://localhost:3000/impact`
- **Tab 4 (Zero-Storage DPDP Trust):** `http://localhost:3000/trust`

---

## 2. 3-Minute Demo Run Order & Cue Sheet

| Timestamp | Screen / Action | Speaker | Talking Points & Visual Cues |
|---|---|---|---|
| **0:00 – 0:20** | **Home (`/`)** | Speaker 1 | *"Today in India, 100 small businesses inquire about commercial telecom, but only 7 get activated. 93 drop out across 3 leaks: slow visits, bill shock, and paperwork failure. Accel Sathi closes all three."* |
| **0:20 – 1:00** | **Step 1 & 2 (`/journey`)** | Speaker 1 | Switch language to **Hindi (हिंदी)**. Click *"जीएसटी नंबर नहीं है"* (Skip GSTIN). Point out: *"15 out of 25 products require no GSTIN. Nobody is blocked."* Tap microphone or use Demo Quick-Fill: *"Ludhiana kirana store with 3 workers"*. Show instant extraction. |
| **1:00 – 1:35** | **Step 3: Quote & Receipt** | Speaker 1 | Point to the **Sathi Receipt**: *"₹1,500/month transparent price. Hardware, installation, Wi-Fi all bundled. Zero bill shock."* Highlight rule citation pills (`R_TIER`, `R_EMP`, `R_TERM`). |
| **1:35 – 2:20** | **Step 4: Smart KYC** | Speaker 2 | Select specimen **K01 (Ramesh Trading)**: show simulated OCR catching a cancelled GSTIN. Point out: *"GST products are blocked, but the business is NOT stranded—15 GST-free broadband options remain."* Complete e-Sign simulation. |
| **2:20 – 2:45** | **Step 5: Live Tracker** | Speaker 1 | Click **"Simulate Demo Speed"**: watch timeline accelerate days into seconds. Show live simulated WhatsApp ping. Click *"Need a person? Callback in 2 hours"* to show human handoff. |
| **2:45 – 3:00** | **Trust & Impact (`/trust`, `/impact`)** | Speaker 2 | Show `/trust`: *"Zero personal data stored. Orders and consent are signed, expiring tokens. Zero Honeypot."* Show `/impact`: *"5.54M rupee budget yields 58% more activations."* |

---

## 3. Fallback Lines (When Live Conditions Fail)

### Scenario A: Gemini Rate Limit (429) or Network Outage
- **What happens:** The system automatically falls back to deterministic template mode. The badge changes from `"AI-explained"` to `"Template"`.
- **Presenter Line:**  
  > *"Notice how the app gracefully defaulted to our deterministic template engine. Our core principle is 'Explain, Decide, Forget'—pure TypeScript rules compute the pricing and bundle, so even if the AI or cloud connection drops, the business owner still receives an instant, transparent quote without interruption."*

### Scenario B: Microphone Permission Denied or Voice Error
- **What happens:** The mic button displays the error message and user types or uses the Quick-Fill chips.
- **Presenter Line:**  
  > *"We respect browser security—voice typing uses native Web Speech API with strict same-origin permissions, and the owner can always select from our 6 one-tap question chips or type their requirements directly."*

### Scenario C: Judge Asks About Real vs. Synthetic Data
- **Presenter Line:**  
  > *"Every calculation, eligibility check, GSTIN checksum, and quote engine is 100% production TypeScript code tested by 160+ unit tests. All external government registries, OCR, and DigiLocker integrations are simulated with 12 specimen MSMEs to ensure zero personal customer data is stored on our servers."*
