/**
 * QStash schedules for the background jobs.
 *   npx.cmd tsx scripts/qstash-schedules.ts --url=https://<deployment>            prints them
 *   npx.cmd tsx scripts/qstash-schedules.ts --url=https://<deployment> --create   creates or updates them
 * --create needs QSTASH_TOKEN in the environment. Fixed schedule IDs make re-running safe.
 * --relay-every=N runs the two frequent jobs every N minutes (use this if your plan's daily message limit is low).
 */
import { Client } from "@upstash/qstash";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const url = arg("url")?.replace(/\/+$/, "");
const every = Number(arg("relay-every") ?? 1);

if (!url || !/^https:\/\//.test(url) || /\/\/(localhost|127\.)/.test(url) || !Number.isInteger(every) || every < 1 || every > 59) {
  console.error("Usage: npx.cmd tsx scripts/qstash-schedules.ts --url=https://<public deployment> [--create] [--relay-every=1..59]");
  process.exit(1);
}

const frequent = every === 1 ? "* * * * *" : `*/${every} * * * *`;
const SCHEDULES = [
  { job: "outbox-relay", cron: frequent },
  { job: "progress-orders", cron: frequent },
  { job: "expire-pending", cron: "*/5 * * * *" },
  { job: "reminders", cron: "45 * * * *" },
  { job: "rollups", cron: "15 * * * *" },
  { job: "retention", cron: "30 20 * * *" }, // 02:00 IST
];

async function main() {
  for (const { job, cron } of SCHEDULES) console.log(`${cron.padEnd(14)} ${url}/api/jobs/${job}`);
  if (!process.argv.includes("--create")) {
    console.log("Nothing created. Add --create to create these schedules.");
    return;
  }
  const token = process.env.QSTASH_TOKEN;
  if (!token) throw new Error("QSTASH_TOKEN is not set");
  const client = new Client({ token, ...(process.env.QSTASH_URL ? { baseUrl: process.env.QSTASH_URL } : {}) });
  for (const { job, cron } of SCHEDULES) {
    await client.schedules.create({
      scheduleId: `accel-sathi-${job}`,
      destination: `${url}/api/jobs/${job}`,
      cron,
      body: "{}",
      headers: { "content-type": "application/json" },
    });
    console.log(`created accel-sathi-${job}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "failed");
  process.exit(1);
});
