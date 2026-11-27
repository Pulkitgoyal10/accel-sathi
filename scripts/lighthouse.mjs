/**
 * Lighthouse mobile run against a running production build, with the V9 budgets.
 *   npm.cmd run start        (in another terminal)
 *   npm.cmd run lighthouse
 * Writes docs/v2/lighthouse/<page>.html and summary.json. Exits 1 when a budget is missed.
 */
import fs from "node:fs";
import path from "node:path";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = path.join(process.cwd(), "docs", "v2", "lighthouse");
const BUDGET = { performance: 85, accessibility: 95 };
const PAGES = [
  ["home", "/"],
  ["product-P04", "/products/P04"],
  ["journey", "/journey"],
];

fs.mkdirSync(OUT, { recursive: true });
const chrome = await chromeLauncher.launch({
  chromePath: chromium.executablePath(),
  chromeFlags: ["--headless=new", "--no-first-run"],
});
const summary = [];
try {
  for (const [name, url] of PAGES) {
    const run = await lighthouse(`${BASE}${url}`, {
      port: chrome.port,
      output: "html",
      onlyCategories: ["performance", "accessibility"],
      logLevel: "error",
      // No embedded screenshots: they are large base64 blobs in a committed report.
      disableFullPageScreenshot: true,
      skipAudits: ["screenshot-thumbnails", "final-screenshot"],
    });
    if (!run) throw new Error(`no result for ${url}`);
    fs.writeFileSync(path.join(OUT, `${name}.html`), String(run.report));
    const score = (key) => Math.round((run.lhr.categories[key].score ?? 0) * 100);
    const row = { page: url, performance: score("performance"), accessibility: score("accessibility") };
    row.pass = row.performance >= BUDGET.performance && row.accessibility >= BUDGET.accessibility;
    summary.push(row);
    console.log(`${row.pass ? "PASS" : "FAIL"} ${url}  performance ${row.performance}  accessibility ${row.accessibility}`);
  }
} finally {
  try {
    await chrome.kill();
  } catch {
    // Windows sometimes holds the temporary profile open for a moment; the report is already written.
  }
}
fs.writeFileSync(
  path.join(OUT, "summary.json"),
  JSON.stringify({ ranAt: new Date().toISOString(), base: BASE, formFactor: "mobile", budget: BUDGET, pages: summary }, null, 2) + "\n"
);
process.exit(summary.every((r) => r.pass) ? 0 : 1);
