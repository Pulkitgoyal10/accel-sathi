import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill } from "@/components/ui/Pill";

export default function WhatsAppPage() {
  return (
    <div className="container py-6">
      <div className="max-w-sm mx-auto">
        <div className="flex items-center gap-2 mb-4">
          <h1 className="text-lg font-bold text-[var(--color-ink)]">WhatsApp Journey</h1>
          <Pill variant="simulated" />
        </div>
        <Card className="bg-[#ECE5DD] border-0" style={{ background: "#ECE5DD" }}>
          <EmptyState
            title="WhatsApp skin coming in P8"
            description="Same domain logic, chat-bubble UI"
          />
        </Card>
      </div>
    </div>
  );
}
