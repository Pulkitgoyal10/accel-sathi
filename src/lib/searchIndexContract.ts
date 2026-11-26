/** GET /api/search-index response: public catalogue names and committed product questions. No prices. */
import { z } from "zod";

export const searchIndexSchema = z.object({
  ok: z.literal(true),
  lang: z.enum(["en", "hi", "pa"]),
  products: z.array(
    z.object({ productId: z.string(), name: z.string(), category: z.string(), highlights: z.array(z.string()) }).strict()
  ),
  faqs: z.array(z.object({ productId: z.string(), productName: z.string(), q: z.string(), a: z.string() }).strict()),
  /** false when the content store could not be read: products are listed, questions are not. */
  contentAvailable: z.boolean(),
});
export type SearchIndexData = z.infer<typeof searchIndexSchema>;
