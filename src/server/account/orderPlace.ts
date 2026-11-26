import "server-only";
import { z } from "zod";

const schema = z.object({
  billing: z.enum(["monthly", "yearly"]),
  install: z.object({ city: z.string(), area: z.string() }).nullable(),
});

/** The parts of an order's details its owner sees. Seeded orders have no details. */
export function orderPlace(details: unknown) {
  const parsed = schema.safeParse(details);
  return parsed.success ? { billing: parsed.data.billing, install: parsed.data.install } : { billing: null, install: null };
}
