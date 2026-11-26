/** What the notification APIs send. Used by the routes and by the pages. */
import { z } from "zod";

export const inboxSchema = z.object({
  ok: z.literal(true),
  signedIn: z.boolean(),
  unread: z.number().int().min(0),
  items: z.array(
    z.object({
      id: z.string(),
      kind: z.string(),
      title: z.string(),
      body: z.string(),
      link: z.string().nullable(),
      read: z.boolean(),
      /** A seeded row: labelled "Demo data" on screen. */
      demo: z.boolean(),
      createdAt: z.string(),
    })
  ),
});
export type Inbox = z.infer<typeof inboxSchema>;

export const pushStatusSchema = z.object({
  ok: z.literal(true),
  signedIn: z.boolean(),
  /** The VAPID public key, or null when web push is not set up on this deployment. */
  publicKey: z.string().nullable(),
});
