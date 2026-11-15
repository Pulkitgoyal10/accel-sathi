import { Stepper } from "@/components/ui/Stepper";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

export default function JourneyPage() {
  return (
    <div className="container py-6 has-sticky-cta">
      <Stepper currentStep={1} className="mb-8" />
      <Card className="max-w-lg mx-auto">
        <EmptyState
          title="Journey coming in P6"
          description="Step 1: Business ID — GSTIN lookup or skip"
        />
      </Card>
    </div>
  );
}
