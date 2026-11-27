/**
 * Renders the 1200 x 900 studio picture of every product and the home page poster, from the same
 * procedural models the viewer uses. Needs a build first:
 *   npm.cmd run build
 *   npm.cmd run studio:render
 * Writes public/products/<id>/studio.webp and public/hero-poster.webp.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const PORT = 3111;
const BASE = `http://localhost:${PORT}`;
const ids = JSON.parse(fs.readFileSync("src/server/data/catalogue.json", "utf8")).map((p) => p.productId);

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
  env: { ...process.env, STUDIO_RENDER: "1" },
  stdio: "ignore",
});

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/studio-render/hero`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("the render server did not start (is the build up to date?)");
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  for (const id of ["hero", ...ids]) {
    await page.goto(`${BASE}/studio-render/${id}`);
    await page.locator('[data-testid="studio"][data-ready="true"]').waitFor({ timeout: 30000 });
    const dataUrl = await page.evaluate(() => document.getElementById("studio-canvas").toDataURL("image/png"));
    let image = sharp(Buffer.from(dataUrl.split(",")[1], "base64"));
    // The poster stays transparent over the page; product pictures get the studio backdrop.
    if (id !== "hero") image = image.flatten({ background: "#F4F5F8" });
    const out = id === "hero" ? "public/hero-poster.webp" : path.join("public", "products", id, "studio.webp");
    await image.resize(1200, 900).webp({ quality: 82 }).toFile(out);
    console.log(`${out}  ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
  }
} finally {
  await browser?.close();
  server.kill();
}
