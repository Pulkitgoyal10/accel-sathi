/**
 * Appends (or replaces) the "V2a product content" section of docs/I18N_REVIEW.md, built from
 * scripts/content/products/*.json. Hindi and Punjabi are pending human review.
 * Run: node scripts/content/append-i18n-review.mjs
 */
import fs from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "scripts", "content", "products");
const doc = path.join(process.cwd(), "docs", "I18N_REVIEW.md");
const START = "<!-- V2A-PRODUCT-CONTENT:START -->";
const END = "<!-- V2A-PRODUCT-CONTENT:END -->";
const cell = (s) => String(s).replace(/\|/g, "\|").replace(/\r?\n/g, " ");

const lines = [
  START,
  "",
  "### V2a product content (Hindi and Punjabi)",
  "",
  "All Hindi (hi) and Punjabi (pa) strings below are **pending human review**. English is the reference. Source files: `scripts/content/products/P01.json` to `P25.json` (edit there, then run `npm.cmd run db:seed`).",
  "No prices appear in this copy; prices are rendered from the catalogue at runtime. Words that stay in English on purpose: Mbps, Gbps, GB, TB, SMS, SIM, GSTIN, UPI, SLA, IVR, IoT, GPS, Wi-Fi, WhatsApp, SSL, DLT, Accel SOC.",
  "",
];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  lines.push(`#### ${d.productId}`, "", "| Field | English | हिन्दी | ਪੰਜਾਬੀ | Status |", "|---|---|---|---|---|");
  const row = (k, en, hi, pa) => lines.push(`| ${k} | ${cell(en)} | ${cell(hi)} | ${cell(pa)} | pending review (V2a) |`);
  row(`${d.productId}.headline`, d.locale.en.headline, d.locale.hi.headline, d.locale.pa.headline);
  d.locale.en.highlights.forEach((_, i) => row(`${d.productId}.highlight.${i + 1}`, d.locale.en.highlights[i], d.locale.hi.highlights[i], d.locale.pa.highlights[i]));
  row(`${d.productId}.description`, d.locale.en.description, d.locale.hi.description, d.locale.pa.description);
  d.locale.en.faqs.forEach((_, i) => {
    row(`${d.productId}.faq.${i + 1}.q`, d.locale.en.faqs[i].q, d.locale.hi.faqs[i].q, d.locale.pa.faqs[i].q);
    row(`${d.productId}.faq.${i + 1}.a`, d.locale.en.faqs[i].a, d.locale.hi.faqs[i].a, d.locale.pa.faqs[i].a);
  });
  d.specs.forEach((s, i) => row(`${d.productId}.spec.${i + 1} (${s.label.en})`, `${s.label.en}: ${s.value.en}`, `${s.label.hi}: ${s.value.hi}`, `${s.label.pa}: ${s.value.pa}`));
  d.reviews.forEach((r, i) => row(`${d.productId}.review.${i + 1}`, r.text.en, r.text.hi, r.text.pa));
  lines.push("");
}
lines.push(END, "");

let text = fs.readFileSync(doc, "utf8");
const a = text.indexOf(START);
const b = text.indexOf(END);
if (a >= 0 && b > a) text = text.slice(0, a) + lines.join("\n") + text.slice(b + END.length).replace(/^\r?\n/, "");
else text = text.replace(/\s*$/, "\n\n") + lines.join("\n");
text = text.replace("pending review (V1d); replaced in V2a", "superseded in V2a (product copy now in `scripts/content/products/*.json`; see the V2a section)").replace("| `scripts/seed/content-stubs.ts` |", "| `scripts/seed/content-stubs.ts` (deleted in V2a) |");
fs.writeFileSync(doc, text);
console.log("docs/I18N_REVIEW.md updated");
