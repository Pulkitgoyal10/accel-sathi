/**
 * The simulated installation clock. A paid order moves on when enough simulated days have passed
 * since payment. The day offsets come from computeTrackerTimeline.
 */
export const PROGRESS_STEPS = [
  { from: "PAID", to: "CONFIRMED", stageId: "docs_verified" },
  { from: "CONFIRMED", to: "INSTALLING", stageId: "install_booked" },
  { from: "INSTALLING", to: "LIVE", stageId: "line_live" },
] as const;
export type ProgressStep = (typeof PROGRESS_STEPS)[number];

/** The stops on the drawn route, in order. A stop's index is the timeline stage. */
export const ROUTE_STAGES = ["order_placed", ...PROGRESS_STEPS.map((s) => s.stageId)] as const;

/** The stage an order status stands at; null before payment and for cancelled orders. */
export function routeStage(status: string): number | null {
  if (status === "PAID") return 0;
  const index = PROGRESS_STEPS.findIndex((s) => s.to === status);
  return index < 0 ? null : index + 1;
}

/** How far along the route a stage is, from 0 to 1. */
export const routeFraction = (stage: number) => Math.min(1, Math.max(0, stage / (ROUTE_STAGES.length - 1)));

/** The steps that are due, in order. `simDayMs` is how long one simulated day lasts in real time. */
export function dueSteps(
  status: string,
  milestones: readonly { stageId: string; dayOffset: number }[],
  paidAt: Date,
  now: Date,
  simDayMs: number
): ProgressStep[] {
  const start = PROGRESS_STEPS.findIndex((s) => s.from === status);
  if (start < 0) return [];
  const due: ProgressStep[] = [];
  for (const step of PROGRESS_STEPS.slice(start)) {
    const milestone = milestones.find((m) => m.stageId === step.stageId);
    if (!milestone || now.getTime() < paidAt.getTime() + milestone.dayOffset * simDayMs) break;
    due.push(step);
  }
  return due;
}
