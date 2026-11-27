/** What POST /api/break-it/replay-webhook answers (attack A6). */
import { z } from "zod";

const delivery = z.object({ status: z.number().int(), outcome: z.string() });
const tally = z.object({ captures: z.number().int(), paidEvents: z.number().int(), status: z.string() });

export const replayReportSchema = z.object({ ok: z.literal(true), first: delivery, replay: delivery, before: tally, after: tally });
export type ReplayReport = z.infer<typeof replayReportSchema>;
