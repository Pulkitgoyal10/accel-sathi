import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseCatalogue, type Product } from "@/domain/catalogue";
import { buildBundle } from "@/domain/bundle";
import { computeTrackerTimeline } from "@/domain/tracker";

describe("domain/tracker", () => {
  const catPath = path.resolve(__dirname, "../../src/server/data/catalogue.json");
  const catalogue: Product[] = parseCatalogue(JSON.parse(fs.readFileSync(catPath, "utf8")));

  it("tracker range matches max typical_install_days producing range such as 5 to 8 days", () => {
    // P01 has typical_install_days = 5
    const profile = { cityTier: 2, numSites: 1, employeeCount: 3, hasGstin: false };
    const bundle = buildBundle(profile, { productIds: ["P01"] }, { catalogue });

    const timeline = computeTrackerTimeline(bundle, "2026-07-15");

    expect(timeline.maxTypicalInstallDays).toBe(5);
    expect(timeline.installRangeMinDays).toBe(5);
    expect(timeline.installRangeMaxDays).toBe(8);
    expect(timeline.rangeLabel).toBe("5 to 8 days");
    expect(timeline.orderDateIso).toBe("2026-07-15");
    expect(timeline.expectedActivationDateIso).toBe("2026-07-20");
  });

  it("handles high-SLA enterprise products like Leased Line (21 to 24 days)", () => {
    // P05 has typical_install_days = 21
    const profile = { cityTier: 1, numSites: 1, employeeCount: 20, hasGstin: true, gstinStatus: "Active" };
    const bundle = buildBundle(profile, { productIds: ["P05"] }, { catalogue });

    const timeline = computeTrackerTimeline(bundle, "2026-07-15");

    expect(timeline.maxTypicalInstallDays).toBe(21);
    expect(timeline.installRangeMinDays).toBe(21);
    expect(timeline.installRangeMaxDays).toBe(24);
    expect(timeline.rangeLabel).toBe("21 to 24 days");
    expect(timeline.expectedActivationDateIso).toBe("2026-08-05");
  });

  it("generates 4 progression milestones with day offsets 0, 1, 2, and maxInstallDays", () => {
    const profile = { cityTier: 1, numSites: 1, employeeCount: 5, hasGstin: true, gstinStatus: "Active" };
    const bundle = buildBundle(profile, { productIds: ["P02"] }, { catalogue }); // P02: 5 days
    const timeline = computeTrackerTimeline(bundle, "2026-07-15");

    expect(timeline.milestones.length).toBe(4);
    expect(timeline.milestones[0].dayOffset).toBe(0);
    expect(timeline.milestones[0].expectedDateIso).toBe("2026-07-15");

    expect(timeline.milestones[1].dayOffset).toBe(1);
    expect(timeline.milestones[1].expectedDateIso).toBe("2026-07-16");

    expect(timeline.milestones[2].dayOffset).toBe(2);
    expect(timeline.milestones[2].expectedDateIso).toBe("2026-07-17");

    expect(timeline.milestones[3].dayOffset).toBe(5);
    expect(timeline.milestones[3].expectedDateIso).toBe("2026-07-20");

    // All simulated items must be tagged simulated
    for (const msg of timeline.simulatedWhatsAppMessages) {
      expect(msg.simulated).toBe(true);
    }
  });
});
