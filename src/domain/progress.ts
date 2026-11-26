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
