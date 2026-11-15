import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export default function ImpactPage() {
  return (
    <div className="container py-6">
      <h1 className="text-2xl font-bold text-[var(--color-ink)] mb-2">Impact</h1>
      <p className="text-sm text-[var(--color-muted)] mb-6">
        Funnel, segments, scenarios — from <code>public/aggregates.json</code>. Coming in P9.
      </p>
      <Card>
        <EmptyState
          title="Impact dashboard coming in P9"
          description="All numbers from scripts/build-aggregates.ts"
        />
      </Card>
    </div>
  );
}
