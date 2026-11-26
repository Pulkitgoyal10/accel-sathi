import type { Metadata } from "next";
import { OrderView } from "@/components/orders/OrderView";
import { getCatalogue } from "@/server/data";

export const metadata: Metadata = { title: "Order" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const names = Object.fromEntries(getCatalogue().map((p) => [p.productId, p.productName]));
  // Nothing about the order is read here: the page asks the API, which checks who is signed in.
  return <OrderView id={id.slice(0, 80)} names={names} />;
}
