/**
 * Fails when the lazy 3D code is over 150 KB gzipped, or when a page would load it up front.
 * Run after a build: npm.cmd run check:3d
 */
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const LIMIT = 150 * 1024;
// Our own marker, and the prefix three.js puts on its messages (its core and its renderer are separate files).
const MARKERS = ["accel-sathi-3d-chunk", "THREE."];
const root = path.join(process.cwd(), ".next");

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

const chunks = walk(path.join(root, "static", "chunks"))
  .filter((f) => f.endsWith(".js"))
  .map((file) => ({ file, code: fs.readFileSync(file, "utf8") }))
  .filter(({ code }) => MARKERS.some((m) => code.includes(m)))
  .map(({ file, code }) => ({ name: path.relative(root, file).replaceAll("\\", "/"), gz: gzipSync(code, { level: 9 }).length }));

if (chunks.length === 0) {
  console.error("FAIL: no 3D chunk found. Run npm.cmd run build first.");
  process.exit(1);
}

const total = chunks.reduce((sum, c) => sum + c.gz, 0);
for (const c of chunks) console.log(`  ${(c.gz / 1024).toFixed(1)} KB gz  ${c.name}`);

const manifest = JSON.parse(fs.readFileSync(path.join(root, "app-build-manifest.json"), "utf8")).pages;
const upFront = Object.entries(manifest).filter(([, files]) => chunks.some((c) => files.includes(c.name)));
const ok = total <= LIMIT && upFront.length === 0;
console.log(`${total <= LIMIT ? "PASS" : "FAIL"}: 3D code is ${(total / 1024).toFixed(1)} KB gzipped (limit ${LIMIT / 1024} KB, all 3D chunks together)`);
if (upFront.length) console.error(`FAIL: loaded with the page by ${upFront.map(([p]) => p).join(", ")}`);
process.exit(ok ? 0 : 1);
