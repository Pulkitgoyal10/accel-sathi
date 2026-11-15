import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export default function ConsolePage() {
  return (
    <div className="container py-6">
      <h1 className="text-2xl font-bold text-[var(--color-ink)] mb-2">Agent Console</h1>
      <p className="text-sm text-[var(--color-muted)] mb-6">
        Human hand-off queue + propensity-ranked synthetic leads. Coming in P9.
      </p>
      <Card>
        <EmptyState
          title="Console coming in P9"
          description="Leads in HumanReview state, propensity-ranked"
        />
      </Card>
    </div>
  );
}
