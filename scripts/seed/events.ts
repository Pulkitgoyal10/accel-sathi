import type * as s from "../../src/server/db/schema";
import { stepRatesBaseline, stepRatesConservative, segmentShares } from "./aggregates";
import { count, DAY_MS, HISTORY_DAYS, VOLUMES, WITH_SATHI_DAYS, type SeedConfig } from "./config";
import { dayWeight } from "./orders";
import { allocate, fakerFor, pad } from "./rng";

type Event = typeof s.events.$inferInsert;

export const STAGES = ["landing", "advisor", "quote", "kyc", "order", "live"] as const;

/**
 * About 60,000 first-party events over 90 days. Days 90-46 ("before Sathi") use the baseline step rates
 * from aggregates.funnel.stepRates. Days 45-0 ("with Sathi, simulated") use the Conservative target rates
 * from aggregates.scenarioTable. Sessions are nested, so each stage's count is the previous count times the
 * step rate (to rounding). The label on /impact must say these are simulated, not measured.
 */
export function buildEvents(cfg: SeedConfig): Event[] {
  const f = fakerFor(cfg.seed, "events");
  const target = count(cfg, VOLUMES.events);

  const days = Array.from({ length: HISTORY_DAYS }, (_, k) => HISTORY_DAYS - 1 - k); // age, oldest first
  const rates = (age: number) => (age < WITH_SATHI_DAYS ? stepRatesConservative : stepRatesBaseline);
  const perLanding = (age: number) => {
    let acc = 1;
    let sum = 1;
    for (const r of rates(age)) sum += acc *= r / 100;
    return sum;
  };
  const w = days.map((age) => dayWeight(cfg, age));
  const k = target / days.reduce((a, age, i) => a + w[i] * perLanding(age), 0);

  const landings = days.map((_, i) => Math.round(k * w[i]));
  const sessions = landings.reduce((a, b) => a + b, 0);
  const segments = allocate(f, sessions, segmentShares);

  const out: Event[] = [];
  const carry = [0, 0, 0, 0, 0];
  let sess = 0;
  let seq = 0;
  days.forEach((age, di) => {
    const variant = age < WITH_SATHI_DAYS ? "with_sathi_simulated" : "baseline";
    const dayStart = cfg.today.getTime() - age * DAY_MS;
    // Error diffusion: the rounding remainder of each stage carries to the next day, so rates hold at any scale.
    const counts = [landings[di]];
    rates(age).forEach((r, i) => {
      const exact = (counts[i] * r) / 100 + carry[i];
      const c = Math.round(exact);
      carry[i] = exact - c;
      counts.push(c);
    });
    for (let i = 0; i < landings[di]; i++, sess++) {
      const t0 = dayStart + f.number.int({ min: 6 * 3600, max: 22 * 3600 }) * 1000;
      const anonId = `anon_${pad(sess, 6)}`;
      STAGES.forEach((name, st) => {
        if (i >= counts[st]) return;
        out.push({
          id: `evt_${pad(seq++, 6)}`,
          anonId,
          userId: null,
          name,
          props: { segment: segments[sess], variant },
          at: new Date(t0 + st * 4 * 60_000),
          source: "seed",
        });
      });
    }
  });
  return out;
}
