import { sql } from "drizzle-orm";
import type { Db as MongoDb } from "mongodb";
import type { AnyPgDb } from "../../src/server/db/types";
import { gstinShare, languageShares, segmentShares, stepRatesBaseline, stepRatesConservative } from "./aggregates";
import { STATUS_WEIGHTS } from "./orders";
import { METHOD_WEIGHTS } from "./payments";
import { STAGES } from "./events";

export interface ReportRow {
  metric: string;
  key: string;
  actual: number;
  expected: number | null;
}
export interface Report {
  tables: Record<string, { total: number; seed: number }>;
  collections: Record<string, { total: number; seed: number }>;
  rows: ReportRow[];
}

const PG_TABLES = [
  "users", "business_profiles", "consents", "saved_quotes", "orders", "order_items", "order_events", "payments",
  "notifications", "kyc_cases", "handoffs", "events", "daily_funnel_stats", "audit_log",
];
const COLLECTIONS = ["product_content", "doc_extractions", "offers", "nudge_rules", "notification_templates", "sim_runs"];

type R = { rows: Record<string, unknown>[] };
const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);

export async function buildReport(db: AnyPgDb, mongo: MongoDb | null): Promise<Report> {
  const q = async (text: ReturnType<typeof sql.raw>) => ((await db.execute(text)) as unknown as R).rows;
  const tables: Report["tables"] = {};
  for (const t of PG_TABLES) {
    const r = (await q(sql.raw(`select count(*)::int as total, count(*) filter (where source = 'seed')::int as seed from ${t}`)))[0];
    tables[t] = { total: Number(r.total), seed: Number(r.seed) };
  }
  const collections: Report["collections"] = {};
  if (mongo) {
    for (const c of COLLECTIONS) collections[c] = { total: await mongo.collection(c).countDocuments(), seed: await mongo.collection(c).countDocuments({ source: "seed" }) };
  }

  const rows: ReportRow[] = [];
  const dist = async (metric: string, query: string, expected: ReadonlyArray<readonly [string, number]>) => {
    const got = await q(sql.raw(query));
    const total = got.reduce((a, r) => a + Number(r.n), 0);
    const sum = expected.reduce((a, [, w]) => a + w, 0);
    for (const [key, w] of expected) {
      const n = Number(got.find((r) => String(r.k) === key)?.n ?? 0);
      rows.push({ metric, key, actual: pct(n, total), expected: Math.round((w / sum) * 1000) / 10 });
    }
  };

  await dist("segment share", "select segment as k, count(*)::int as n from business_profiles where source='seed' group by 1", segmentShares);
  for (const [seg] of segmentShares) {
    const r = (await q(sql.raw(`select count(*)::int as n, count(*) filter (where has_gstin)::int as g from business_profiles where source='seed' and segment='${seg}'`)))[0];
    rows.push({ metric: "GSTIN present", key: seg, actual: pct(Number(r.g), Number(r.n)), expected: Math.round(gstinShare[seg] * 1000) / 10 });
  }
  await dist("language share", "select language as k, count(*)::int as n from users where source='seed' group by 1", languageShares);
  await dist("order status", "select status as k, count(*)::int as n from orders where source='seed' group by 1", STATUS_WEIGHTS);
  await dist("payment method", "select method as k, count(*)::int as n from payments where source='seed' group by 1", METHOD_WEIGHTS);
  await dist("payment status", "select status as k, count(*)::int as n from payments where source='seed' group by 1", [["succeeded", 85], ["failed", 10], ["pending", 5]]);
  await dist("kyc status", "select status as k, count(*)::int as n from kyc_cases where source='seed' group by 1", [["PASSED", 70], ["NEEDS_REVIEW", 18], ["FAILED", 12]]);

  // Funnel: stage-to-stage conversion, before (baseline) and with Sathi (simulated).
  for (const [variant, rates] of [["baseline", stepRatesBaseline], ["with_sathi_simulated", stepRatesConservative]] as const) {
    const got = await q(sql.raw(`select name as k, count(*)::int as n from events where source='seed' and props->>'variant'='${variant}' group by 1`));
    const n = (s: string) => Number(got.find((r) => r.k === s)?.n ?? 0);
    STAGES.slice(1).forEach((st, i) => rows.push({ metric: `funnel ${variant}`, key: `${STAGES[i]} -> ${st}`, actual: pct(n(st), n(STAGES[i])), expected: rates[i] }));
  }
  return { tables, collections, rows };
}

export function formatReport(r: Report): string {
  const out: string[] = ["Rows per table (total / seed)"];
  for (const [t, v] of Object.entries(r.tables)) out.push(`  ${t.padEnd(22)} ${String(v.total).padStart(7)} / ${String(v.seed).padStart(7)}`);
  if (Object.keys(r.collections).length) {
    out.push("", "Documents per collection (total / seed)");
    for (const [t, v] of Object.entries(r.collections)) out.push(`  ${t.padEnd(22)} ${String(v.total).padStart(7)} / ${String(v.seed).padStart(7)}`);
  }
  out.push("", "Distribution check (actual % vs aggregates.json %)");
  let last = "";
  for (const x of r.rows) {
    if (x.metric !== last) out.push(`  ${x.metric}`);
    last = x.metric;
    out.push(`    ${x.key.padEnd(30)} ${String(x.actual).padStart(6)}   target ${x.expected ?? "-"}`);
  }
  return out.join("\n");
}
