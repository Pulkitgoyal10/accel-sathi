import type { Metadata } from "next";
import { PayScreen } from "@/components/payments/PayScreen";

export const metadata: Metadata = { title: "Test payment" };

export default async function MockPayPage({ params }: { params: Promise<{ intentId: string }> }) {
  const { intentId } = await params;
  // Nothing is read here: the page asks the API, which checks who is signed in.
  return <PayScreen intentId={intentId.slice(0, 80)} />;
}
