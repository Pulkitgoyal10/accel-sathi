import { Landing, type LandingCategory } from "@/components/landing/Landing";
import { getCatalogue } from "@/server/data";

/** Categories and their photos come from the catalogue, so the carousel can never list one we do not sell. */
export default function HomePage() {
  const categories: LandingCategory[] = [];
  for (const product of getCatalogue()) {
    const known = categories.find((c) => c.category === product.category);
    if (known) known.count++;
    else categories.push({ category: product.category, productId: product.productId, count: 1 });
  }
  return <Landing categories={categories} />;
}
