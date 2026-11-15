/**
 * scripts/extract-pack.mjs
 * Extracts source/6ae1873397bc1_digital__3_.zip into the correct project locations.
 * Idempotent — safe to run multiple times.
 * Windows-compatible: uses adm-zip and Node fs, no bash.
 */

import AdmZip from "adm-zip";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC_ZIP = path.join(ROOT, "source", "6ae1873397bc1_digital__3_.zip");

const DATA_RAW = path.join(ROOT, "data", "raw");
const DOCS_SOURCE = path.join(ROOT, "docs", "source");
const SCRIPTS_DIR = path.join(ROOT, "scripts"); // already exists

// Files we expect inside the YTL data pack
const YTL_DATA_FILES = [
  "product_catalogue.csv",
  "smb_leads.csv",
  "mock_gstin_registry.csv",
  "mock_udyam_registry.csv",
  "README.md",
];

const written = [];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeFile(dest, buffer) {
  ensureDir(path.dirname(dest));
  fs.writeFileSync(dest, buffer);
  written.push(dest.replace(ROOT + path.sep, "").replaceAll(path.sep, "/"));
}

function isMacOSEntry(entryName) {
  return entryName.startsWith("__MACOSX/") || path.basename(entryName).startsWith("._");
}

// ── 1. Open outer zip ────────────────────────────────────────────────────────
if (!fs.existsSync(SRC_ZIP)) {
  console.error("ERROR: source zip not found:", SRC_ZIP);
  process.exit(1);
}

const outer = new AdmZip(SRC_ZIP);
const outerEntries = outer.getEntries().filter((e) => !isMacOSEntry(e.entryName));

// Find the two inner zips by name pattern
const ytlEntry = outerEntries.find((e) => e.entryName.includes("YTL_TrackA_Udyam_Digital_Data"));
const airtelEntry = outerEntries.find((e) => e.entryName.includes("airtel_sync") && e.entryName.endsWith(".zip"));

if (!ytlEntry) { console.error("ERROR: YTL data zip not found inside outer zip"); process.exit(1); }
if (!airtelEntry) { console.error("ERROR: Airtel SYNC zip not found inside outer zip"); process.exit(1); }

// ── 2. Extract YTL data pack ─────────────────────────────────────────────────
const ytlZip = new AdmZip(ytlEntry.getData());
ensureDir(DATA_RAW);
ensureDir(path.join(DATA_RAW, "kyc_documents"));

for (const entry of ytlZip.getEntries()) {
  if (isMacOSEntry(entry.entryName) || entry.isDirectory) continue;
  const name = entry.entryName; // e.g. "kyc_documents/K01_address_proof.png" or "smb_leads.csv"
  const dest = path.join(DATA_RAW, name);
  writeFile(dest, entry.getData());
}

// ── 3. Extract Airtel SYNC pack ───────────────────────────────────────────────
ensureDir(DOCS_SOURCE);
const airtelZip = new AdmZip(airtelEntry.getData());
for (const entry of airtelZip.getEntries()) {
  if (isMacOSEntry(entry.entryName) || entry.isDirectory) continue;
  const basename = path.basename(entry.entryName);
  writeFile(path.join(DOCS_SOURCE, basename), entry.getData());
}

// ── 4. Copy Mighty Rabbits deck to docs/source/ ───────────────────────────────
for (const filename of ["Mighty Rabbits.pptx", "Mighty Rabbits.pdf"]) {
  const src = path.join(ROOT, "source", filename);
  if (fs.existsSync(src)) {
    const dest = path.join(DOCS_SOURCE, filename.replace(/ /g, "_"));
    fs.copyFileSync(src, dest);
    written.push(`docs/source/${filename.replace(/ /g, "_")}`);
  } else {
    console.warn("WARN: not found, skipping:", src);
  }
}

// ── 5. Print tree ─────────────────────────────────────────────────────────────
console.log("\n✅  Extraction complete. Files written:\n");
const grouped = {};
for (const f of written.sort()) {
  const dir = f.split("/").slice(0, -1).join("/") || ".";
  (grouped[dir] ??= []).push(path.basename(f));
}
for (const [dir, files] of Object.entries(grouped)) {
  console.log(`  ${dir}/`);
  for (const f of files) console.log(`    ${f}`);
}
console.log(`\n  Total: ${written.length} files\n`);
