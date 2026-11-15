import fs from "node:fs";
import path from "node:path";
import { parseCatalogue } from "../src/domain/catalogue";
import { buildBundle, NAMED_RECIPES } from "../src/domain/bundle";
import { quote } from "../src/domain/quote";

const ROOT = path.resolve(import.meta.dirname, "..");
const catData = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "server", "data", "catalogue.json"), "utf8"));
const catalogue = parseCatalogue(catData);

let md = `# Accel Sathi — Computed Bundle Recipe Results

> Generated honestly from \`src/domain/bundle.ts\` and \`src/domain/quote.ts\` using catalogue midpoint prices.
> Date: 2026-11-15.
> All figures are exclusive of 18% GST.

---

`;

for (const recipe of NAMED_RECIPES) {
  const bundle = buildBundle(
    recipe.recommendedProfile,
    { productIds: recipe.productIds, recipeName: recipe.name },
    { catalogue, priceMode: "mid" }
  );

  const q = quote(bundle, { yearlyDiscountPercent: 10 });

  md += `## ${recipe.name}\n\n`;
  md += `**Tagline**: ${recipe.tagline}\n\n`;
  md += `**Target Profile**: ${recipe.targetSegment} segment, ${recipe.recommendedProfile.numSites} site(s), ${recipe.recommendedProfile.employeeCount} staff, Tier ${recipe.recommendedProfile.cityTier}, GSTIN: ${recipe.recommendedProfile.hasGstin ? "Active" : "None"}\n\n`;
  md += `### Computed Pricing\n\n`;
  md += `- **Monthly Total (Mid Price)**: ₹${q.monthlyTotalInr.toLocaleString("en-IN")}/month\n`;
  md += `- **One-time Setup Fee**: ₹${q.oneTimeSetupInr.toLocaleString("en-IN")}\n`;
  md += `- **Amortized Setup Fee (Spread Option)**: ₹${q.setupFeeSpreadMonthlyInr.toLocaleString("en-IN")}/month\n`;
  md += `- **Contract Commitment**: ${q.contractMonths} months\n`;
  md += `- **Yearly Plan (10% Discount)**: ₹${q.yearlyPlan.monthlyEquivalentInr.toLocaleString("en-IN")}/month (Annual total: ₹${q.yearlyPlan.annualTotalInr.toLocaleString("en-IN")}, saves ₹${q.yearlyPlan.annualSavingsInr.toLocaleString("en-IN")}/yr)\n\n`;
  md += `### Itemized Bill of Materials\n\n`;
  md += `| Product ID | Product Name | Qty | Unit | Unit Mid Price (₹) | Line Total (₹/mo) | Prerequisite Add? |\n`;
  md += `|------------|--------------|-----|------|-------------------|-------------------|-------------------|\n`;

  for (const item of bundle.items) {
    md += `| ${item.productId} | ${item.productName} | ${item.quantity} | ${item.unit} | ₹${item.unitPriceInr.toLocaleString("en-IN")} | ₹${item.totalMonthlyInr.toLocaleString("en-IN")} | ${item.isDependencyAddition ? "Yes (Auto)" : "No"} |\n`;
  }

  if (bundle.held.length > 0) {
    md += `\n**Held Back Products**:\n`;
    for (const h of bundle.held) {
      md += `- **${h.productName}** (${h.productId}): ${h.reasons.map(r => r.message).join("; ")}\n`;
    }
  }

  md += `\n---\n\n`;
}

fs.writeFileSync(path.join(ROOT, "docs", "BUNDLE_RESULTS.md"), md);
console.log("✅ Wrote docs/BUNDLE_RESULTS.md successfully.");
