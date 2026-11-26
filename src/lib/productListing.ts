/**
 * What the /products page receives from the server. Shared by the server loader and the client
 * island. No prices here beyond the catalogue's own fields on `Product`.
 */
import { z } from "zod";

const localeCard = z.object({ headline: z.string(), highlights: z.array(z.string()) });

export const listingContentSchema = z.object({
  en: localeCard,
  hi: localeCard,
  pa: localeCard,
});
export type ListingContent = z.infer<typeof listingContentSchema>;

export const listingExtraSchema = z.object({
  /** null when the content store could not be read: the card then shows catalogue facts only. */
  content: listingContentSchema.nullable(),
  image: z.object({ src: z.string(), blur: z.string().nullable() }),
});
export type ListingExtra = z.infer<typeof listingExtraSchema>;

export const listingContentMapSchema = z.record(z.string(), listingExtraSchema);
export type ListingExtras = z.infer<typeof listingContentMapSchema>;
