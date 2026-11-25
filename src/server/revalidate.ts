import "server-only";
import { revalidateTag } from "next/cache";
import { invalidate } from "./cache";

export const productTag = (id: string) => `product:${id}`;

/** Call after a product's content changes: busts the Next data cache and the Redis keys. */
export async function revalidateProduct(id: string): Promise<void> {
  const tag = productTag(id);
  revalidateTag(tag);
  await invalidate(tag);
}
