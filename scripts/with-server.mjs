#!/usr/bin/env node
/**
 * scripts/with-server.mjs
 * Starts "next start" on port 3100 (after a successful build),
 * polls GET /api/health every second for up to 60 seconds,
 * then runs the given command with a 3-minute timeout,
 * and kills the server on exit.
 *
 * Usage:
 *   node scripts/with-server.mjs "<command to run>"
 *
 * Example:
 *   node scripts/with-server.mjs "npx.cmd playwright test e2e/voice.spec.ts"
 *
 * Exits with the command's exit code.
 */

import { spawn, execSync } from "child_process";
import { existsSync } from "fs";
import { join } from "path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const PORT = 3100;
const HEALTH_URL = `http://localhost:${PORT}/api/health`;
const POLL_INTERVAL_MS = 1000;
const MAX_WAIT_MS = 60000;
const CMD_TIMEOUT_MS = 3 * 60 * 1000; // 3 minutes

const userCommand = process.argv.slice(2).join(" ");
if (!userCommand) {
  console.error("Usage: node scripts/with-server.mjs \"<command>\"");
  process.exit(1);
}

// Verify build exists
if (!existsSync(join(ROOT, ".next"))) {
  console.error("[with-server] .next directory not found. Run npm run build first.");
  process.exit(1);
}

console.log(`[with-server] Starting Next.js on port ${PORT}...`);

const isWindows = process.platform === "win32";
const nextCli = join(ROOT, "node_modules", "next", "dist", "bin", "next");
const nextArgs = [nextCli, "start", "-p", String(PORT)];

const serverProc = spawn(process.execPath, nextArgs, {
  cwd: ROOT,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, PORT: String(PORT) },
  shell: false,
});

serverProc.stdout.on("data", (d) => process.stdout.write(`[server] ${d}`));
serverProc.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));

function killServer() {
  if (!serverProc.killed) {
    if (isWindows) {
      try {
        execSync(`taskkill /PID ${serverProc.pid} /T /F`, { stdio: "ignore" });
      } catch { /* ignore */ }
    } else {
      serverProc.kill("SIGTERM");
    }
  }
}

process.on("exit", killServer);
process.on("SIGINT", () => { killServer(); process.exit(130); });
process.on("SIGTERM", () => { killServer(); process.exit(143); });

serverProc.on("exit", (code) => {
  if (code !== null && code !== 0) {
    console.error(`[with-server] Server exited unexpectedly with code ${code}`);
    process.exit(1);
  }
});

// Poll health endpoint
async function waitForServer() {
  const start = Date.now();
  while (Date.now() - start < MAX_WAIT_MS) {
    try {
      const res = await fetch(HEALTH_URL);
      if (res.ok) {
        console.log(`[with-server] Server healthy at ${HEALTH_URL} (${Date.now() - start}ms)`);
        return true;
      }
    } catch {
      // Not ready yet
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }
  console.error(`[with-server] Server did not become healthy within ${MAX_WAIT_MS}ms`);
  return false;
}

const healthy = await waitForServer();
if (!healthy) {
  killServer();
  process.exit(1);
}

// Run the command with timeout
console.log(`[with-server] Running: ${userCommand}`);
const cmdProc = spawn(userCommand, [], {
  cwd: ROOT,
  stdio: "inherit",
  shell: true,
  env: { ...process.env, BASE_URL: `http://localhost:${PORT}` },
});

const cmdTimer = setTimeout(() => {
  console.error(`[with-server] Command timed out after ${CMD_TIMEOUT_MS}ms`);
  if (isWindows) {
    try { execSync(`taskkill /PID ${cmdProc.pid} /T /F`, { stdio: "ignore" }); } catch { /* ignore */ }
  } else {
    cmdProc.kill("SIGTERM");
  }
  killServer();
  process.exit(124); // standard timeout exit code
}, CMD_TIMEOUT_MS);

cmdProc.on("exit", (code) => {
  clearTimeout(cmdTimer);
  killServer();
  console.log(`[with-server] Command exited with code ${code ?? 0}`);
  process.exit(code ?? 0);
});
