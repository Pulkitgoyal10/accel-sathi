/**
 * The "Simulated live" stream (V8b): synthetic leads walk the funnel. Pure and seeded: lead n of a
 * seed always ends the same way. Pass rates are the Conservative TARGET rates. A drop's reason is
 * drawn in the proportions of today's drop reasons for that stage.
 */
export const SIM_SEED = 20261125; // the same seed as the demo data

export const SIM_STAGES = ["Lead", "Contacted", "Needs assessed", "Quote accepted", "KYC complete", "Activated"] as const;
export type SimStage = (typeof SIM_STAGES)[number];

export type DropReasons = Record<string, Record<string, number>>;

export interface SimState {
  seed: number;
  leads: number;
  /** How many reached each stage. */
  reached: number[];
  /** Drops by the stage they were lost at, then by reason. */
  drops: Record<string, Record<string, number>>;
}

/** A number in [0, 1) fixed by the seed, the lead and the draw. */
export function draw(seed: number, lead: number, n: number): number {
  let t = (seed ^ Math.imul(lead + 1, 0x9e3779b1) ^ Math.imul(n + 1, 0x85ebca6b)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function pickReason(reasons: Record<string, number>, at: number): string {
  const entries = Object.entries(reasons);
  let left = at * entries.reduce((a, [, n]) => a + n, 0);
  for (const [reason, n] of entries) if ((left -= n) < 0) return reason;
  return entries[entries.length - 1]?.[0] ?? "Unknown";
}

export const emptySim = (seed = SIM_SEED): SimState => ({ seed, leads: 0, reached: SIM_STAGES.map(() => 0), drops: {} });

/** Adds `count` more leads. Returns a new state. */
export function advanceSim(state: SimState, count: number, passRates: readonly number[], reasons: DropReasons): SimState {
  const reached = [...state.reached];
  const drops = Object.fromEntries(Object.entries(state.drops).map(([k, v]) => [k, { ...v }]));
  for (let lead = state.leads; lead < state.leads + count; lead++) {
    reached[0]++;
    for (let step = 0; step < passRates.length; step++) {
      if (draw(state.seed, lead, step * 2) * 100 < passRates[step]) {
        reached[step + 1]++;
        continue;
      }
      const stage = SIM_STAGES[step];
      const reason = pickReason(reasons[stage] ?? {}, draw(state.seed, lead, step * 2 + 1));
      const at = (drops[stage] ??= {});
      at[reason] = (at[reason] ?? 0) + 1;
      break;
    }
  }
  return { seed: state.seed, leads: state.leads + count, reached, drops };
}
