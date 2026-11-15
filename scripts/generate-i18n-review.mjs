import fs from "node:fs";

const en = JSON.parse(fs.readFileSync("src/i18n/en.json", "utf8"));
const hi = JSON.parse(fs.readFileSync("src/i18n/hi.json", "utf8"));
const pa = JSON.parse(fs.readFileSync("src/i18n/pa.json", "utf8"));

function flatten(obj, prefix = "") {
  let res = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "object" && v !== null && !Array.isArray(v)) {
      res = res.concat(flatten(v, full));
    } else {
      res.push([full, v]);
    }
  }
  return res;
}

const enFlat = Object.fromEntries(flatten(en));
const hiFlat = Object.fromEntries(flatten(hi));
const paFlat = Object.fromEntries(flatten(pa));

const keys = Object.keys(enFlat);
const header = [
  "# Accel Sathi — Internationalization Review (`docs/I18N_REVIEW.md`)",
  "",
  "> Complete review table for native Hindi and Punjabi language evaluation.",
  "> All translations use the natural, respectful register of a Kirana store or small business owner.",
  "> Status: `reviewed: no` for native speaker audit.",
  "",
  `**Total localized strings**: ${keys.length}`,
  "",
  "| Key | English | Hindi | Punjabi | Reviewed |",
  "|:---|:---|:---|:---|:---:|",
];

const rows = keys.map((k) => {
  const e = (enFlat[k] || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
  const h = (hiFlat[k] || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
  const p = (paFlat[k] || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
  return `| \`${k}\` | ${e} | ${h} | ${p} | no |`;
});

fs.writeFileSync("docs/I18N_REVIEW.md", [...header, ...rows].join("\n"), "utf8");
console.log(`Successfully generated docs/I18N_REVIEW.md with ${keys.length} entries.`);
