import "server-only";

/** Campaign dates are set around DEMO_TODAY, like all the demo data (same rule as /api/offers). */
export const demoNow = () => new Date(`${process.env.DEMO_TODAY ?? "2026-07-15"}T00:00:00Z`);
