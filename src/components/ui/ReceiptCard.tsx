import { cn } from "@/lib/utils";
import { ChevronRight, X } from "lucide-react";

/** Shell receipt card — accordion-style, expandable */
interface ReceiptItem {
  productId: string;
  name: string;
  priceInr: number;
  unit: string;
  quantity: number;
  reason: string;
}

interface HeldItem {
  productId: string;
  name: string;
  reason: string;
}

interface ReceiptCardProps {
  items: ReceiptItem[];
  heldBack: HeldItem[];
  monthlyTotal: number;
  setupFee: number;
  contractMonths: number;
  className?: string;
}

export function ReceiptCard({
  items,
  heldBack,
  monthlyTotal,
  setupFee,
  contractMonths,
  className,
}: ReceiptCardProps) {
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

  return (
    <div className={cn("rounded-[var(--radius-card)] border border-[var(--color-border)] bg-white overflow-hidden", className)}>
      {/* Header */}
      <div className="bg-[var(--color-brand-tint)] px-5 py-4 border-b border-[var(--color-border)]">
        <p className="text-xs font-medium text-[var(--color-muted)] uppercase tracking-wide">Sathi Receipt</p>
        <p className="text-3xl font-bold text-[var(--color-ink)] mt-1">
          {fmt(monthlyTotal)}<span className="text-base font-normal text-[var(--color-muted)]">/mo</span>
        </p>
        {setupFee > 0 && (
          <p className="text-sm text-[var(--color-muted)] mt-0.5">
            + {fmt(setupFee)} setup · {contractMonths}-month contract
          </p>
        )}
      </div>

      {/* Included items */}
      <ul className="divide-y divide-[var(--color-border)]">
        {items.map((item) => (
          <li key={item.productId} className="flex items-start gap-3 px-5 py-3">
            <ChevronRight className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--color-success)]" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-[var(--color-ink)]">
                {item.name}
                {item.quantity > 1 && (
                  <span className="ml-1 text-[var(--color-muted)] text-xs">×{item.quantity}</span>
                )}
              </p>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">{item.reason}</p>
            </div>
            <span className="text-sm font-semibold text-[var(--color-ink)] whitespace-nowrap">
              {fmt(item.priceInr * item.quantity)}<span className="font-normal text-[var(--color-muted)] text-xs">/{item.unit}</span>
            </span>
          </li>
        ))}
      </ul>

      {/* Held back */}
      {heldBack.length > 0 && (
        <div className="border-t border-[var(--color-border)] px-5 py-3 bg-[var(--color-bg)]">
          <p className="text-xs font-medium text-[var(--color-muted)] mb-2">Not included this time</p>
          <ul className="space-y-2">
            {heldBack.map((item) => (
              <li key={item.productId} className="flex items-start gap-2">
                <X className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-[var(--color-muted)]" />
                <div>
                  <span className="text-xs font-medium text-[var(--color-ink)]">{item.name}</span>
                  <span className="text-xs text-[var(--color-muted)]"> — {item.reason}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
