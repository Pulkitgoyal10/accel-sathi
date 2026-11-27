// npm run loadtest [-- --smoke]: runs k6 against a server started with LOADTEST=1 (never production).
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (!process.env.TOKEN_SECRET) throw new Error("TOKEN_SECRET is not set");
const base = process.env.BASE_URL || "http://localhost:3000";
const smoke = process.argv.includes("--smoke");
const bundled = "C:\\Program Files\\k6\\k6.exe";
mkdirSync("docs/scale/raw", { recursive: true });
const out = `docs/scale/raw/${smoke ? "smoke" : "load"}-summary.json`;
const run = spawnSync(existsSync(bundled) ? bundled : "k6", ["run", "--summary-export", out, "load/k6/scenarios.js"], {
  stdio: "inherit",
  env: {
    ...process.env,
    BASE_URL: base,
    LOADTEST_TOKEN: createHmac("sha256", process.env.TOKEN_SECRET).update("accel-sathi-loadtest-v1").digest("hex"),
    ...(smoke ? { SMOKE: "1" } : {}),
  },
});
process.exit(run.status ?? 1);
