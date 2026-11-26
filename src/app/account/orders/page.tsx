import type { Metadata } from "next";
import { OrderList } from "@/components/orders/OrderList";

export const metadata: Metadata = { title: "My orders" };

export default function OrdersPage() {
  return <OrderList />;
}
