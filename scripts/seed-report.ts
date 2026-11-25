/** npm run seed:report: counts per table and collection, plus the distribution check against aggregates.json. */
import { connect, parseTarget } from "./seed/connect";
import { buildReport, formatReport } from "./seed/report";

async function main() {
  const conn = await connect(parseTarget(process.argv.slice(2)));
  try {
    console.log(formatReport(await buildReport(conn.pg, conn.mongo)));
  } finally {
    await conn.close();
  }
}

main().catch((e: unknown) => {
  console.error("seed:report failed:", e instanceof Error ? e.message : "error");
  process.exit(1);
});
