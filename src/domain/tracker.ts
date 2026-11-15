/**
 * src/domain/tracker.ts
 * Pure TypeScript order installation timeline and expected delivery estimator.
 * Deterministic function of orderDate and bundle typical_install_days.
 * Zero I/O, zero external dependencies.
 */

import type { BundleResult } from "./bundle";

export interface TrackerMilestone {
  stageId: "order_placed" | "docs_verified" | "install_booked" | "line_live";
  titleKey: string;
  dayOffset: number;
  expectedDateIso: string;
  isCompleted: boolean;
  isSimulated: boolean;
  statusLabel: string;
}

export interface TrackerTimeline {
  orderDateIso: string;
  maxTypicalInstallDays: number;
  installRangeMinDays: number;
  installRangeMaxDays: number;
  rangeLabel: string; // e.g. "5 to 8 days"
  expectedActivationDateIso: string;
  milestones: TrackerMilestone[];
  simulatedWhatsAppMessages: Array<{
    stageId: string;
    dayOffset: number;
    messageKey: string;
    simulated: true;
  }>;
}

function addDays(base: Date, days: number): Date {
  const result = new Date(base.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function toIsoDate(d: Date): string {
  return d.toISOString().split("T")[0];
}

/**
 * Computes deterministic order tracker timeline from bundle and order date.
 */
export function computeTrackerTimeline(
  bundle: BundleResult,
  orderDateInput: Date | string = "2026-07-15"
): TrackerTimeline {
  const baseDate = typeof orderDateInput === "string"
    ? new Date(orderDateInput.includes("T") ? orderDateInput : `${orderDateInput}T00:00:00Z`)
    : new Date(orderDateInput.getTime());

  const maxInstallDays = bundle.maxTypicalInstallDays > 0
    ? bundle.maxTypicalInstallDays
    : Math.max(3, ...bundle.items.map(i => i.typicalInstallDays || 3));

  const installRangeMinDays = maxInstallDays;
  const installRangeMaxDays = maxInstallDays + 3;
  const rangeLabel = `${installRangeMinDays} to ${installRangeMaxDays} days`;

  const orderPlacedDate = toIsoDate(baseDate);
  const docsVerifiedDate = toIsoDate(addDays(baseDate, 1));
  const installBookedDate = toIsoDate(addDays(baseDate, 2));
  const lineLiveDate = toIsoDate(addDays(baseDate, maxInstallDays));

  const milestones: TrackerMilestone[] = [
    {
      stageId: "order_placed",
      titleKey: "tracker.stage.order_placed",
      dayOffset: 0,
      expectedDateIso: orderPlacedDate,
      isCompleted: true,
      isSimulated: false,
      statusLabel: "Completed",
    },
    {
      stageId: "docs_verified",
      titleKey: "tracker.stage.docs_verified",
      dayOffset: 1,
      expectedDateIso: docsVerifiedDate,
      isCompleted: false,
      isSimulated: true,
      statusLabel: "In progress (Day 0 to 1)",
    },
    {
      stageId: "install_booked",
      titleKey: "tracker.stage.install_booked",
      dayOffset: 2,
      expectedDateIso: installBookedDate,
      isCompleted: false,
      isSimulated: true,
      statusLabel: "Scheduled by Day 2",
    },
    {
      stageId: "line_live",
      titleKey: "tracker.stage.line_live",
      dayOffset: maxInstallDays,
      expectedDateIso: lineLiveDate,
      isCompleted: false,
      isSimulated: true,
      statusLabel: `Live in ${rangeLabel}`,
    },
  ];

  const simulatedWhatsAppMessages = [
    {
      stageId: "order_placed",
      dayOffset: 0,
      messageKey: "whatsapp.msg.order_received",
      simulated: true as const,
    },
    {
      stageId: "docs_verified",
      dayOffset: 1,
      messageKey: "whatsapp.msg.docs_approved",
      simulated: true as const,
    },
    {
      stageId: "install_booked",
      dayOffset: 2,
      messageKey: "whatsapp.msg.technician_assigned",
      simulated: true as const,
    },
    {
      stageId: "line_live",
      dayOffset: maxInstallDays,
      messageKey: "whatsapp.msg.service_active",
      simulated: true as const,
    },
  ];

  return {
    orderDateIso: orderPlacedDate,
    maxTypicalInstallDays: maxInstallDays,
    installRangeMinDays,
    installRangeMaxDays,
    rangeLabel,
    expectedActivationDateIso: lineLiveDate,
    milestones,
    simulatedWhatsAppMessages,
  };
}
