# Smart KYC Document Analysis & Specimen Findings (K01 to K12)

This document records the visual and technical audit of all 47 specimen KYC documents in `data/raw/kyc_documents` for applicants K01 through K12, conducted for the **Accel Sathi** hackathon prototype ("Project Udyam Digital", Airtel SYNC | YTL Hackathon 2026).

Reference baseline date (`DEMO_TODAY`): **2026-07-15**.
Freshness policy: Address proofs must be within 90 days of baseline (dated on or after 2026-04-16).

---

## Summary Matrix

| Applicant | Business Name | Documents Present | Primary Issues / Findings | Expected KYC Status |
|:--- |:--- |:---:|:--- |:--- |
| **K01** | Vindhya Tours & Travels | 4/4 | GSTIN Cancelled in registry; Blank Udyam number | **Blocked for GST products** (15 GST-free eligible) |
| **K02** | Harmony Dental Care | 4/4 | Rotated scan (~8°); OCR ambiguity digit `0` vs letter `O` in GSTIN | **Needs your action** (Format / Checksum) |
| **K03** | Ganesh Woodcraft | 4/4 | All documents clean, valid, active and matched | **Verified** |
| **K04** | Saffron Dental Care LLP | 4/4 | GST certificate is heavily blurred / low resolution (OCR confidence ~0.45) | **Human review** (Low OCR confidence) |
| **K05** | Balaji Realty LLP | **3/4** | Udyam certificate missing entirely | **Incomplete** (Udyam required for Udyam bundle) |
| **K06** | Saffron Unisex Salon | 4/4 | Corrupted GSTIN (`08YKZXS8189L1Z0` fails checksum & registry lookup) | **Needs your action** / **Blocked for GST** |
| **K07** | Neelgiri Physio Clinic | 4/4 | Name discrepancy: Legal name on cert states `Shri Physio Clinic` | **Human review** (Name discrepancy) |
| **K08** | Green Leaf Legal Associates | 4/4 | Clean documents; font glyph zero/O resolved by registry | **Verified** |
| **K09** | Kaveri Insurance Advisors | 4/4 | All documents clean, valid, active and matched | **Verified** |
| **K10** | Kaveri Stays LLP | 4/4 | All documents clean, valid, active and matched | **Verified** |
| **K11** | Trinity Bake House Pvt Ltd | 4/4 | Stale address proof (Bill dated `2025-10-31`, 257 days old > 90 days) | **Needs your action** (Fresh bill required) |
| **K12** | Star Electronics | 4/4 | All documents clean, valid, active and matched | **Verified** |

---

## Detailed Applicant Audit

### K01 — Vindhya Tours & Travels
- **Files**:
  - `K01_gst_certificate.png`: GSTIN `37IHKXV5167L1ZS`, Legal name `Neha Kaur (Prop. Vindhya Tours & Travels)`, Trade name `Vindhya Tours & Travels`, Pincode `118383`.
  - `K01_udyam_certificate.png`: Enterprise name `Vindhya Tours & Travels`, City `Visakhapatnam`, Date `2024-03-24`.
  - `K01_signatory_id.png`: Neha Kaur, Office admin, `SYN-ID-346190`, Valid till `2028-03-26`.
  - `K01_address_proof.png`: Electricity Bill dated `2026-06-26` (19 days old, fresh), Pincode `118383`.
- **Problems Detected**:
  1. `K01_gst_certificate.png`: In the mock GST registry, GSTIN `37IHKXV5167L1ZS` exists with status **`Cancelled`**. Triggers rule `KYC_GSTIN_REGISTRY`. Blocked for GST-requiring products; lead continues with 15 GST-free products.
  2. `K01_udyam_certificate.png`: The "Udyam reg. number" field is **completely blank** on the specimen document. Triggers rule `KYC_UDYAM_FORMAT_REGISTRY`.

### K02 — Harmony Dental Care
- **Files**:
  - `K02_gst_certificate.png`: Skewed/rotated image (~8° tilt). Printed text shows `19E0GXH4115Y1ZL` with digit `0` in character 4.
  - `K02_udyam_certificate.png`: Udyam `UDYAM-WB-00-5053330`, Enterprise `Harmony Dental Care`.
  - `K02_signatory_id.png`: Joseph Shah, Manager, `SYN-ID-816907`, Valid till `2028-09-10`.
  - `K02_address_proof.png`: Electricity Bill dated `2026-05-22` (54 days old, fresh), Pincode `347550`.
- **Problems Detected**:
  1. `K02_gst_certificate.png`: Physical document is rotated/skewed.
  2. `K02_gst_certificate.png`: Character 4 is printed or read as digit `0` instead of letter `O` (`19E0GXH4115Y1ZL`). In the GST registry, the registered number is `19EOGXH4115Y1ZL` (Active). The digit `0` causes checksum calculation failure. Suggestion / auto-correction prompt required.

### K03 — Ganesh Woodcraft
- **Files**:
  - `K03_gst_certificate.png`: GSTIN `27XUIXG0767D1ZP` (Active), Joseph Singh (Prop. Ganesh Woodcraft), Pincode `411231`.
  - `K03_udyam_certificate.png`: Udyam `UDYAM-MH-00-9516696`, Active.
  - `K03_signatory_id.png`: Joseph Singh, Owner, `SYN-ID-447889`, Valid till `2028-07-04`.
  - `K03_address_proof.png`: Electricity Bill dated `2026-05-30` (46 days old, fresh), Pincode `411231`.
- **Problems Detected**: None. Golden path applicant (Verified).

### K04 — Saffron Dental Care LLP
- **Files**:
  - `K04_gst_certificate.png`: Severely blurred / low resolution image.
  - `K04_udyam_certificate.png`: Udyam `UDYAM-MH-00-6131836`, Active.
  - `K04_signatory_id.png`: Fatima Pillai, Partner, `SYN-ID-609396`, Valid till `2028-08-03`.
  - `K04_address_proof.png`: Electricity Bill dated `2026-05-28` (48 days old, fresh), Pincode `137452`.
- **Problems Detected**:
  1. `K04_gst_certificate.png`: Document image is heavily blurred. OCR extraction confidence is very low (< 0.50). Triggers human review due to legibility uncertainty.

### K05 — Balaji Realty LLP
- **Files**:
  - `K05_gst_certificate.png`: GSTIN `32TZAXB5481U1Z1` (Active), Balaji Realty LLP, Pincode `752083`.
  - `K05_signatory_id.png`: Anita Shah, Owner, `SYN-ID-587234`, Valid till `2029-09-11`.
  - `K05_address_proof.png`: Electricity Bill dated `2026-06-11` (34 days old, fresh), Pincode `752083`.
- **Problems Detected**:
  1. `K05_udyam_certificate.png`: **Missing document**. Only 3 files exist for K05. Triggers rule `KYC_DOC_PRESENT`. If bundle contains Udyam-dependent products, status is `Incomplete`.

### K06 — Saffron Unisex Salon
- **Files**:
  - `K06_gst_certificate.png`: Printed GSTIN `08YKZXS8189L1Z0`.
  - `K06_udyam_certificate.png`: Udyam `UDYAM-RJ-00-6577157`, Active.
  - `K06_signatory_id.png`: Pooja Shah, Owner, `SYN-ID-118354`, Valid till `2028-09-15`.
  - `K06_address_proof.png`: Electricity Bill dated `2026-06-11` (34 days old, fresh), Pincode `194057`.
- **Problems Detected**:
  1. `K06_gst_certificate.png`: The printed GSTIN `08YKZXS8189L1Z0` fails the checksum algorithm and does not exist in the mock registry (which holds `08YKZXS5189L1ZO`). Triggers rule `KYC_GSTIN_REGISTRY`.

### K07 — Neelgiri Physio Clinic
- **Files**:
  - `K07_gst_certificate.png`: GSTIN `07CPCXN0398P1ZT`, Legal name `Neha Banerjee (Prop. Shri Physio Clinic)`, Trade name `Neelgiri Physio Clinic`.
  - `K07_udyam_certificate.png`: Udyam `UDYAM-DL-00-9565547`, Enterprise `Neelgiri Physio Clinic`.
  - `K07_signatory_id.png`: Neha Banerjee, Manager, `SYN-ID-178237`, Valid till `2030-05-05`.
  - `K07_address_proof.png`: Electricity Bill dated `2026-07-05` (10 days old, fresh), Pincode `334596`.
- **Problems Detected**:
  1. `K07_gst_certificate.png`: Internal name discrepancy on certificate. Legal name references `Shri Physio Clinic` whereas Trade name, Udyam, ID and Address bill all state `Neelgiri Physio Clinic`. Per AGENTS.md rules, name discrepancies trigger `KYC_NAME_MATCH` -> **`Human review`** (never an automatic fail).

### K08 — Green Leaf Legal Associates
- **Files**:
  - `K08_gst_certificate.png`: GSTIN `24XORXG9365M1Z3` (Active), Joseph Rao (Prop. Green Leaf Legal Associates), Pincode `348176`.
  - `K08_udyam_certificate.png`: Udyam `UDYAM-GJ-00-8477445`, Active.
  - `K08_signatory_id.png`: Joseph Rao, Office admin, `SYN-ID-393148`, Valid till `2027-09-18`.
  - `K08_address_proof.png`: Electricity Bill dated `2026-05-26` (50 days old, fresh), Pincode `348176`.
- **Problems Detected**: None. Golden path applicant (Verified). Note: Font glyph on certificate resembles digit 0 but resolves to letter O in registry.

### K09 — Kaveri Insurance Advisors
- **Files**:
  - `K09_gst_certificate.png`: GSTIN `37LDYXK0296F1ZB` (Active), Anita Kulkarni (Prop. Kaveri Insurance Advisors), Pincode `405337`.
  - `K09_udyam_certificate.png`: Udyam `UDYAM-AP-00-9751562`, Active.
  - `K09_signatory_id.png`: Anita Kulkarni, Office admin, `SYN-ID-126040`, Valid till `2027-12-22`.
  - `K09_address_proof.png`: Electricity Bill dated `2026-07-10` (5 days old, fresh), Pincode `405337`.
- **Problems Detected**: None. Golden path applicant (Verified).

### K10 — Kaveri Stays LLP
- **Files**:
  - `K10_gst_certificate.png`: GSTIN `27QHJXK0658U1ZL` (Active), Kaveri Stays LLP, Pincode `570043`.
  - `K10_udyam_certificate.png`: Udyam `UDYAM-MH-00-7183141`, Active.
  - `K10_signatory_id.png`: Nisha Arora, Owner, `SYN-ID-247542`, Valid till `2029-06-01`.
  - `K10_address_proof.png`: Electricity Bill dated `2026-06-18` (27 days old, fresh), Pincode `570043`.
- **Problems Detected**: None. Golden path applicant (Verified).

### K11 — Trinity Bake House Pvt Ltd
- **Files**:
  - `K11_gst_certificate.png`: GSTIN `03KGZXT1320R1ZZ` (Active), Trinity Bake House Pvt Ltd, Pincode `541498`.
  - `K11_udyam_certificate.png`: Udyam `UDYAM-PB-00-9719478`, Active.
  - `K11_signatory_id.png`: Vikram Pillai, Owner, `SYN-ID-440312`, Valid till `2028-12-23`.
  - `K11_address_proof.png`: Electricity Bill dated `2025-10-31`.
- **Problems Detected**:
  1. `K11_address_proof.png`: **Stale address proof**. Dated `2025-10-31`, which is 257 days old relative to demo baseline `2026-07-15` (violating 90-day threshold). Triggers rule `KYC_ADDRESS_FRESH` -> Status: **`Needs your action`** ("Please upload an address proof issued within the last 90 days").

### K12 — Star Electronics
- **Files**:
  - `K12_gst_certificate.png`: GSTIN `37NBLXS1145E1ZU` (Active), Pooja Agarwal (Prop. Star Electronics), Pincode `762071`.
  - `K12_udyam_certificate.png`: Udyam `UDYAM-AP-00-5186772`, Active.
  - `K12_signatory_id.png`: Pooja Agarwal, Owner, `SYN-ID-365512`, Valid till `2029-03-03`.
  - `K12_address_proof.png`: Electricity Bill dated `2026-07-06` (9 days old, fresh), Pincode `762071`.
- **Problems Detected**: None. Golden path applicant (Verified).
