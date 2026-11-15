import { Card } from "@/components/ui/Card";

export default function TrustPage() {
  return (
    <div className="container py-6 max-w-2xl">
      <h1 className="text-2xl font-bold text-[var(--color-ink)] mb-2">Privacy & Trust</h1>
      <p className="text-sm text-[var(--color-muted)] mb-6">
        How Accel Sathi handles your data — DPDP-aware, demo-transparent.
      </p>
      <Card className="prose prose-sm max-w-none">
        <h2>Data collected and why</h2>
        <p>
          Accel Sathi collects only what each step needs. Business identifiers (GSTIN,
          Udyam) are used only to look up trade name, city and tier — never stored. KYC
          documents are processed for field extraction and discarded at the end of your
          browser session.
        </p>
        <h2>Where data lives</h2>
        <p>
          All journey state lives in your browser tab. No database of people exists.
          Orders are represented as signed, expiring tokens — no personal data is stored
          server-side.
        </p>
        <h2>What is simulated</h2>
        <ul>
          <li>GSTIN registry lookup (mock CSV)</li>
          <li>Udyam registry lookup (mock CSV)</li>
          <li>OCR document reading</li>
          <li>DigiLocker fetch</li>
          <li>OTP verification</li>
          <li>e-Sign</li>
          <li>UPI Autopay</li>
          <li>WhatsApp status messages</li>
          <li>Installation tracker clock</li>
          <li>Human callback SLA</li>
        </ul>
        <h2>AI (Gemini)</h2>
        <p>
          Your free-text input is scrubbed of PII (phones, emails, ID numbers) before
          reaching Gemini. Gemini only extracts structured fields — it never decides
          eligibility, pricing or KYC outcomes.
        </p>
        <h2>Consent</h2>
        <p>
          DPDP-aware consent is collected before KYC. You can withdraw at any time by
          closing the tab. Full privacy note coming in P9.
        </p>
      </Card>
    </div>
  );
}
