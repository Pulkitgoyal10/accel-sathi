#!/usr/bin/env node
/**
 * scripts/check-secrets.mjs
 * Checks that no real API keys have leaked into:
 *   - .next/static/** (client bundles)
 *   - .next/server/app/** (server bundles)
 *   - git-tracked files
 *
 * Exits 1 if any pattern is found. Exits 0 if clean.
 * Never prints any matched key value — only the file path and pattern name.
 */

import { readFileSync, readdirSync, statSync, existsSync } from "fs";
import { join, relative } from "path";
import { execSync } from "child_process";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");

// Patterns to search for (compiled once)
const SECRET_PATTERNS = [
  { name: "GEMINI_API_KEY", re: /AIza[0-9A-Za-z_-]{35}/g },
  // Postgres connection URLs that embed a password (user:password@host); template placeholders like ${x} are ignored
  { name: "POSTGRES_URL_WITH_PASSWORD", re: /postgres(?:ql)?:\/\/[^\s:@/'"`${}]+:[^\s@/'"`${}]+@/g },
  // long base64-like tokens. Skips only docs/lighthouse-*.json (base64 screenshots);
  // those files are still scanned for GEMINI_API_KEY.
  {
    name: "UPSTASH_TOKEN",
    re: /[A-Za-z0-9_-]{120,}/g,
    skip: (rel) => /^docs\/lighthouse-[^/]*\.json$/.test(rel),
  },
];

// Files extensions to scan in bundles
const BUNDLE_EXTENSIONS = new Set([".js", ".json", ".txt"]);

let foundAny = false;

function scanFile(filePath) {
  let content;
  try {
    content = readFileSync(filePath, "utf8");
  } catch {
    return;
  }
  const rel = relative(ROOT, filePath).replace(/\\/g, "/");
  for (const { name, re, skip } of SECRET_PATTERNS) {
    if (skip && skip(rel)) continue;
    re.lastIndex = 0;
    if (re.test(content)) {
      console.error(`[check:secrets] FAIL — Pattern "${name}" found in: ${rel}`);
      foundAny = true;
    }
  }
}

function walkDir(dir, fn) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walkDir(full, fn);
    } else if (BUNDLE_EXTENSIONS.has(full.slice(full.lastIndexOf(".")))) {
      fn(full);
    }
  }
}

// 1. Scan .next/static (client bundles)
console.log("[check:secrets] Scanning .next/static ...");
walkDir(join(ROOT, ".next", "static"), scanFile);

// 2. Scan .next/server/app (server bundles — only JS/JSON)
console.log("[check:secrets] Scanning .next/server/app ...");
walkDir(join(ROOT, ".next", "server", "app"), scanFile);

// 3. Check git-tracked files
console.log("[check:secrets] Checking git-tracked files ...");
try {
  const gitFiles = execSync("git ls-files", { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((f) => f.trim())
    .filter(Boolean);

  for (const relFile of gitFiles) {
    const absFile = join(ROOT, relFile);
    // Skip binary-looking files and .next outputs
    if (relFile.startsWith(".next/") || relFile.startsWith("node_modules/")) continue;
    // Only check text files
    const ext = relFile.slice(relFile.lastIndexOf("."));
    if (![".ts", ".tsx", ".js", ".mjs", ".json", ".md", ".txt", ".env", ".yml", ".yaml"].includes(ext)) continue;
    scanFile(absFile);
  }
} catch (e) {
  console.warn("[check:secrets] Could not run git ls-files:", e.message);
}

// 4. Check if any .env* files (other than .env.example) are git-tracked
console.log("[check:secrets] Checking for tracked .env files ...");
try {
  const trackedEnv = execSync("git ls-files .env* 2>&1", { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((f) => f.trim())
    .filter(Boolean)
    .filter((f) => f !== ".env.example");
  if (trackedEnv.length > 0) {
    console.error(`[check:secrets] FAIL — .env files are git-tracked: ${trackedEnv.join(", ")}`);
    foundAny = true;
  }
} catch {
  // git command failed — not a git repo or no .env files; ignore
}

if (foundAny) {
  console.error("[check:secrets] FAILED — secrets detected. See above.");
  process.exit(1);
} else {
  console.log("[check:secrets] PASS — no secrets detected in bundles or git-tracked files.");
  process.exit(0);
}
