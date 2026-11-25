#!/usr/bin/env node
/**
 * Runs drizzle-kit with .env.local loaded (drizzle-kit only reads .env).
 * Usage: node scripts/db-kit.mjs <generate|migrate|studio>
 * Never prints env values.
 */
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const cmd = process.argv[2];
if (!["generate", "migrate", "studio"].includes(cmd ?? "")) {
  console.error("Usage: node scripts/db-kit.mjs <generate|migrate|studio>");
  process.exit(2);
}
if (cmd !== "generate" && !process.env.DATABASE_URL_UNPOOLED) {
  console.error("DATABASE_URL_UNPOOLED is not set. See plan/v2/SETUP_ACCOUNTS.md.");
  process.exit(1);
}
const r = spawnSync(process.execPath, ["node_modules/drizzle-kit/bin.cjs", cmd], { stdio: "inherit" });
process.exit(r.status ?? 1);
