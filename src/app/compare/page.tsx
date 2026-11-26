import type { Metadata } from "next";
import { CompareView } from "@/components/compare/CompareView";
import { parseCompareIds } from "@/lib/compare";
import { getCatalogue } from "@/server/data";
import { getDetailContent } from "@/server/productDetailCache";

export const metadata: Metadata = {
  title: "Compare products",
  description: "Up to three business products side by side: catalogue prices, specifications and eligibility.",
};

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const catalogue = getCatalogue();
  const parsed = parseCompareIds((await searchParams).ids, new Set(catalogue.map((p) => p.productId)));
  const contents = await Promise.all(parsed.ids.map((id) => getDetailContent(id)));
  const specs = Object.fromEntries(
    parsed.ids.map((id, i) => {
      const c = contents[i];
      return [id, c ? { en: c.en.specs, hi: c.hi.specs, pa: c.pa.specs } : null];
    })
  );

  return (
    <CompareView
      key={parsed.ids.join()}
      catalogue={catalogue}
      ids={parsed.ids}
      specs={specs}
      truncated={parsed.truncated}
      unknown={parsed.unknown}
    />
  );
}
